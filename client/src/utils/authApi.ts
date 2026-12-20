import {
  AuthStatusResponse,
  RtcConfigResponse,
  SystemReadinessStatus,
  UserRole,
} from '@shared/types';
import { t as tr } from '../i18n';

async function parseError(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string; message?: string };
    return data.error || data.message || fallback;
  } catch {
    return fallback;
  }
}

export async function fetchAuthStatus(): Promise<AuthStatusResponse> {
  const res = await fetch('/api/auth/me', { credentials: 'include' });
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

export async function logoutAccount(): Promise<void> {
  await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
  });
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
