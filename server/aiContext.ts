import { AIKeyRejectedError } from './ai/errors';
import { AsyncLocalStorage } from 'node:async_hooks';
import fs from 'node:fs';
import path from 'node:path';
import type { Request } from 'express';
import { normalizeLessonLanguage, type AIUsageStatus, type LessonLanguage } from '../shared/types';
import type { LessonChapter } from '../shared/books/types';
import type { RequestWithAuth } from './security';

/**
 * Who an AI call is for. Every AI call made while handling a request, a classroom message or a
 * live-notes update runs inside one of these, so the server can count it against that school's
 * daily allowance and decide whether ready-made demo content may be shown.
 */
export interface AIRunContext {
  /** Usage is pooled under this key: the school's email domain, else one account, room or visitor. */
  schoolKey: string;
  /** Shown to teachers, e.g. "oakfield.edu" or "your account". */
  schoolLabel: string;
  /** A "Try a demo" classroom: ready-made sample content is allowed. */
  demo: boolean;
  /** The teacher whose preferences apply (the classroom's owner, else the signed-in teacher). */
  teacherUserId?: string | null;
  /** The lesson's title and subject, used to pick the school memory that fits. */
  memoryHint?: string;
  /** The lesson's (or the teacher's screen) language: AI text is written in it. */
  language?: LessonLanguage;
  /** The class a request belongs to, when nobody is signed in and its teacher has an account. */
  classCode?: string;
  /** Told once a call is about to be paid with the site's key. May refuse it by throwing. */
  onCharge?: () => void;
  /** The class and the chapter of the school book the lesson is about. */
  lesson?: LessonChapter | null;
}

const als = new AsyncLocalStorage<AIRunContext>();

export function runWithAIContext<T>(ctx: AIRunContext, fn: () => T): T {
  return als.run(ctx, fn);
}

export function currentAIContext(): AIRunContext | undefined {
  return als.getStore();
}

/** Personal email providers: everyone there is their own "school". */
const PUBLIC_EMAIL_DOMAINS = new Set(
  (
    'gmail.com googlemail.com outlook.com hotmail.com live.com msn.com yahoo.com yahoo.co.uk ymail.com icloud.com me.com mac.com ' +
    'aol.com proton.me protonmail.com pm.me gmx.com gmx.de gmx.net web.de mail.com zoho.com yandex.com yandex.ru qq.com 163.com ' +
    'hey.com fastmail.com tutanota.com example.com'
  ).split(' ')
);

type UserLookup = (id: string) => { id: string; email: string; emailVerified?: boolean } | undefined;

/** The school an address belongs to (its domain), or null for personal mail providers. */
export function schoolDomainForEmail(email: string): string | null {
  const domain = email.split('@')[1]?.toLowerCase().trim();
  return domain && !PUBLIC_EMAIL_DOMAINS.has(domain) ? domain : null;
}
let findUser: UserLookup = () => undefined;

/** The server passes its account lookup in at start-up (keeps the AI engines free of the database). */
export function setAIUserLookup(fn: UserLookup): void {
  findUser = fn;
}

/**
 * Whose memory and AI allowance a teacher uses. Teachers at a school domain share them, but only
 * once their address is verified, so nobody joins a school by typing its domain. Until then they
 * keep their own (`pendingSchool` names the school they will join).
 */
type OrgLookup = (userId: string) => { id: string; name: string; sharedMemory: boolean } | null;
let findOrg: OrgLookup = () => null;

/** Phase 25: the server passes in the school-organization lookup at start-up. */
export function setAIOrgLookup(fn: OrgLookup): void {
  findOrg = fn;
}

export function schoolForUser(
  userId: string | null | undefined
): { schoolKey: string; schoolLabel: string; pendingSchool?: string } | null {
  if (!userId) return null;
  // A school organization (joined with its invite code) comes first: its teachers share memory
  // and the AI allowance whatever their email address.
  const org = findOrg(userId);
  if (org?.sharedMemory) return { schoolKey: `school:org-${org.id}`, schoolLabel: org.name };
  const user = findUser(userId);
  if (!user) return { schoolKey: `user:${userId}`, schoolLabel: 'your account' };
  const domain = schoolDomainForEmail(user.email);
  if (domain && user.emailVerified) return { schoolKey: `school:${domain}`, schoolLabel: domain };
  return domain
    ? { schoolKey: `user:${user.id}`, schoolLabel: 'your account', pendingSchool: domain }
    : { schoolKey: `user:${user.id}`, schoolLabel: 'your account' };
}

export function contextForRoom(
  roomCode: string,
  ownerUserId: string | null | undefined,
  demo = false,
  memoryHint?: string,
  language?: LessonLanguage,
  lesson?: LessonChapter | null
): AIRunContext {
  const school = schoolForUser(ownerUserId);
  return {
    schoolKey: school?.schoolKey ?? `room:${roomCode}`,
    schoolLabel: school?.schoolLabel ?? 'this classroom',
    demo,
    teacherUserId: ownerUserId ?? null,
    memoryHint,
    language,
    lesson,
  };
}

export function contextForRequest(
  req: Request,
  fallbackIp: string,
  room?: { code: string; ownerUserId?: string | null; demo?: boolean; memoryHint?: string; language?: LessonLanguage; lesson?: LessonChapter | null }
): AIRunContext {
  const user = (req as RequestWithAuth).authUser;
  const school = schoolForUser(user?.id) ?? (room ? schoolForUser(room.ownerUserId) : null);
  return {
    schoolKey: school?.schoolKey ?? (room ? `room:${room.code}` : `ip:${fallbackIp}`),
    ...(!user && room?.ownerUserId && !room.demo ? { classCode: room.code } : {}),
    schoolLabel: school?.schoolLabel ?? 'this device',
    demo: Boolean(room?.demo),
    teacherUserId: user?.id ?? room?.ownerUserId ?? null,
    memoryHint: room?.memoryHint,
    language: room?.language ?? normalizeLessonLanguage(req.get?.('x-lumina-lang')),
    lesson: room?.lesson,
  };
}

/**
 * Ready-made sample content (canned quizzes, tutor replies, teaching packs) is only for local
 * development and "Try a demo" classrooms. In production, a real classroom never sees it: when the
 * AI can't answer, the teacher gets a clear error instead.
 */
export function demoContentAllowed(): boolean {
  if (process.env.LUMINA_DEMO_CONTENT?.trim().toLowerCase() === 'true') return true;
  if (process.env.NODE_ENV !== 'production') return true;
  return Boolean(currentAIContext()?.demo);
}

export class AIUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AIUnavailableError';
  }
}

/**
 * Where a feature used to fall back to ready-made sample content: returns that sample only in
 * development or a demo classroom. Otherwise throws a clear error the teacher can act on.
 */
export function demoOr<T>(feature: string, makeSample: () => T, cause?: unknown): T {
  if (cause instanceof AIBudgetExceededError) throw cause;
  if (demoContentAllowed()) return makeSample();
  if (cause instanceof AIUnavailableError || cause instanceof AIKeyRejectedError) throw cause;
  if (cause instanceof Error && cause.message) console.warn(`[ai] ${feature} failed:`, cause.message);
  throw new AIUnavailableError(`Lumina's AI isn't available right now, so it couldn't ${feature}. Try again in a moment.`);
}

// ---------------------------------------------------------------------------------------------
// Daily AI allowance per school
// ---------------------------------------------------------------------------------------------

export function dailyUnitsLimit(): number {
  const raw = Number(process.env.AI_DAILY_UNITS_PER_SCHOOL);
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 4000;
}

/** Small, frequent calls (live notes, voice commands, quick tests) cost 1; full generations cost 3. */
export function unitsForCall(fast: boolean | undefined): number {
  return fast ? 1 : 3;
}

interface UsageFile {
  day: string;
  used: Record<string, number>;
}

/** Where today's usage is kept. The server plugs in its database (synced to the cloud) at start-up. */
export interface AIUsageStore {
  load(day: string): Record<string, number>;
  save(day: string, used: Record<string, number>): void;
  /** Several servers: what the others have counted for this school. */
  others?(day: string, schoolKey: string): number;
}

const dayKey = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);
const nextMidnight = (now = Date.now()) => {
  const d = new Date(now);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
};

function fileStore(): AIUsageStore {
  const file = () => path.join(process.env.DATA_DIR?.trim() || path.join(process.cwd(), 'data'), 'ai-usage.json');
  return {
    load(day) {
      try {
        const parsed = JSON.parse(fs.readFileSync(file(), 'utf8')) as UsageFile;
        return parsed?.day === day && parsed.used && typeof parsed.used === 'object' ? parsed.used : {};
      } catch {
        return {};
      }
    },
    save(day, used) {
      fs.mkdirSync(path.dirname(file()), { recursive: true });
      fs.writeFileSync(file(), JSON.stringify({ day, used }));
    },
  };
}

let store: AIUsageStore = fileStore();
let usage: UsageFile = { day: dayKey(), used: {} };
let loaded = false;
let saveTimer: NodeJS.Timeout | null = null;

export function setAIUsageStore(next: AIUsageStore): void {
  store = next;
  loaded = false;
}

function ensureLoaded(): void {
  const today = dayKey();
  if (!loaded || usage.day !== today) {
    if (loaded) saveNow(); // finish yesterday's count before starting today's
    loaded = true;
    try {
      usage = { day: today, used: { ...store.load(today) } };
    } catch (err) {
      console.warn('[ai-usage] could not load:', err instanceof Error ? err.message : err);
      usage = { day: today, used: {} };
    }
  }
}

function saveNow(): void {
  try {
    store.save(usage.day, usage.used);
  } catch (err) {
    console.warn('[ai-usage] could not save:', err instanceof Error ? err.message : err);
  }
}

function scheduleSave(): void {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    saveNow();
  }, 2000);
  saveTimer.unref?.();
}

export function flushAIUsage(): void {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  if (loaded) saveNow();
}

const usedElsewhere = (schoolKey: string): number => store.others?.(usage.day, schoolKey) ?? 0;

export function getAIUsage(schoolKey: string, schoolLabel: string): AIUsageStatus {
  ensureLoaded();
  const limit = dailyUnitsLimit();
  const used = (usage.used[schoolKey] || 0) + usedElsewhere(schoolKey);
  return { schoolLabel, used, limit, remaining: Math.max(0, limit - used), resetsAt: nextMidnight() };
}

export class AIBudgetExceededError extends AIUnavailableError {
  constructor(label: string, message?: string) {
    super(
      message ??
      `${label === 'your account' ? 'Your account has' : label === 'this classroom' || label === 'this device' ? 'This classroom has' : `${label} has`} used today’s AI allowance. It resets at midnight UTC. Board tools keep working; AI features return tomorrow.`
    );
    this.name = 'AIBudgetExceededError';
  }
}

/**
 * Counts a server-paid AI call against the current school. Calls made with the teacher's own API
 * key are not counted. Throws when the allowance is used up.
 */
export function chargeAICall(units: number): void {
  const ctx = currentAIContext();
  if (!ctx) return;
  ensureLoaded();
  const limit = dailyUnitsLimit();
  const elsewhere = usedElsewhere(ctx.schoolKey);
  const used = (usage.used[ctx.schoolKey] || 0) + elsewhere;
  if (used + units > limit) throw new AIBudgetExceededError(ctx.schoolLabel);
  ctx.onCharge?.();
  usage.used[ctx.schoolKey] = used - elsewhere + units;
  if (used + units >= limit * 0.8 && used < limit * 0.8) {
    console.log(`[ai-usage] ${ctx.schoolKey} reached 80% of today's AI allowance (${limit} units)`);
  }
  scheduleSave();
}

/** For tests. */
export function resetAIUsageForTests(): void {
  usage = { day: dayKey(), used: {} };
  loaded = true;
}
