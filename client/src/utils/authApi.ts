import { forgetTeacherTokens } from './aiSettingsStorage';
import {
  AuthStatusResponse,
  AuthUser,
  RtcConfigResponse,
  SystemReadinessStatus,
  UserRole,
} from '@shared/types';
import { t as tr } from '../i18n';
import { notOk, passing } from './said';

async function parseError(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string; message?: string };
    if (data.error || data.message) return (data.error || data.message)!;
  } catch { /* not from our server: a page of the host */ }
  return notOk(res.status, fallback);
}

export async function fetchAuthStatus(): Promise<AuthStatusResponse> {
  let res = await fetch('/api/auth/me', { credentials: 'include' });
  // A server that is just starting has not said that nobody is signed in.
  for (const wait of [2000, 5000, 10_000]) {
    if (!passing(res.status)) break;
    await new Promise((go) => { setTimeout(go, wait); });
    res = await fetch('/api/auth/me', { credentials: 'include' });
  }
  if (!res.ok) {
    return { user: null, requireAuth: false };
  }
  return (await res.json()) as AuthStatusResponse;
}

export async function registerAccount(params: {
  name: string;
  email: string;
  password: string;
  role: UserRole;
}): Promise<AuthStatusResponse> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    throw new Error(await parseError(res, tr('Could not create account.')));
  }
  return (await res.json()) as AuthStatusResponse;
}

export async function loginAccount(params: {
  email: string;
  password: string;
}): Promise<AuthStatusResponse> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    throw new Error(await parseError(res, tr('Sign in failed. Check your email and password.')));
  }
  return (await res.json()) as AuthStatusResponse;
}

export interface VerificationSendResponse {
  sent: boolean;
  reason?: 'not_configured' | 'failed' | 'too_soon' | 'already_verified';
  retryInSec?: number;
  /** Development servers only: the link they would have emailed. */
  devLink?: string;
  error?: string;
}

/** Emails a fresh confirmation link to the signed-in account. Never throws. */
export async function sendVerificationLink(): Promise<VerificationSendResponse> {
  try {
    const res = await fetch('/api/auth/verify-email/send', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const data = (await res.json().catch(() => ({}))) as VerificationSendResponse;
    return { ...data, sent: Boolean(data.sent) };
  } catch {
    return { sent: false, reason: 'failed', error: tr('The email couldn’t be sent. Please try again in a few minutes.') };
  }
}

/** Uses a confirmation link's token. */
export async function confirmEmailToken(token: string): Promise<{ user: AuthUser | null; schoolDomain: string | null }> {
  const res = await fetch('/api/auth/verify-email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ token }),
  });
  if (!res.ok) throw new Error(await parseError(res, tr('This confirmation link isn’t valid.')));
  return (await res.json()) as { user: AuthUser | null; schoolDomain: string | null };
}

/** Rejects when the server didn't end the session: on a shared computer nobody may think they are signed out while they are not. */
export async function logoutAccount(): Promise<void> {
  const failed = tr('You are still signed in: the server didn’t answer. Try again.');
  const res = await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => null);
  if (!res?.ok) throw new Error(failed);
  forgetTeacherTokens();
}

export async function fetchSystemReadiness(): Promise<SystemReadinessStatus> {
  const res = await fetch('/api/health', { credentials: 'include' });
  if (!res.ok) {
    throw new Error(await parseError(res, tr('Could not load server readiness status.')));
  }
  return (await res.json()) as SystemReadinessStatus;
}

export async function fetchRtcConfig(): Promise<RtcConfigResponse> {
  const res = await fetch('/api/rtc/config', { credentials: 'include' });
  if (!res.ok) {
    return {
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
      turnConfigured: false,
    };
  }
  return (await res.json()) as RtcConfigResponse;
}
