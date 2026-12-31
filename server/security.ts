import type { Hit, SharedCounts } from './sharedCounts';
import cors from 'cors';
import { AIBudgetExceededError, AIRunContext, runWithAIContext } from './aiContext';
import type { NextFunction, Request, Response } from 'express';
import crypto from 'node:crypto';
import type { IncomingHttpHeaders, IncomingMessage } from 'node:http';
import net, { isIP } from 'node:net';
import type { AuthUser, RtcConfigResponse } from '../shared/types';
import { getEnvAIStatus } from './ai/providerRunner';

export type RequestWithAuth = Request & { authUser?: AuthUser | null };

interface CounterBucket {
  count: number;
  resetAt: number;
}

interface DailyBucket {
  dayKey: string;
  count: number;
}

const minuteGeneralBuckets = new Map<string, CounterBucket>();
const minuteAiBuckets = new Map<string, CounterBucket>();
const authWindowBuckets = new Map<string, CounterBucket>();
const dailyAiBuckets = new Map<string, DailyBucket>();

function currentUtcDayKey(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

function nextUtcMidnightTs(now = Date.now()): number {
  const d = new Date(now);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0, 0);
}

// Prune expired buckets periodically without holding the Node event loop open
setInterval(() => {
  const now = Date.now();
  const today = currentUtcDayKey(now);
  for (const [k, b] of minuteGeneralBuckets.entries()) {
    if (b.resetAt <= now) minuteGeneralBuckets.delete(k);
  }
  for (const [k, b] of minuteAiBuckets.entries()) {
    if (b.resetAt <= now) minuteAiBuckets.delete(k);
  }
  for (const [k, b] of authWindowBuckets.entries()) {
    if (b.resetAt <= now) authWindowBuckets.delete(k);
  }
  for (const [k, b] of dailyAiBuckets.entries()) {
    if (b.dayKey !== today) dailyAiBuckets.delete(k);
  }
}, 5 * 60 * 1000).unref();

function getPositiveIntEnv(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

export function getRateLimitConfig() {
  return {
    apiRateLimitPerMin: getPositiveIntEnv('API_RATE_LIMIT_PER_MIN', 180),
    aiRateLimitPerMin: getPositiveIntEnv('AI_RATE_LIMIT_PER_MIN', 30),
    aiDailyQuotaPerIp: getPositiveIntEnv('AI_DAILY_QUOTA_PER_IP', 250),
  };
}

function isPrivateLanHostname(hostname: string): boolean {
  const clean = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (clean === 'localhost' || clean === '127.0.0.1' || clean === '::1') return true;
  if (net.isIPv4(clean)) {
    const [a, b] = clean.split('.').map(Number);
    if (a === 10 || a === 127) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
  }
  return false;
}

function getAllowedOriginsList(): string[] {
  const raw = process.env.ALLOWED_ORIGINS?.trim();
  if (!raw) return [];
  return raw
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, '').toLowerCase())
    .filter(Boolean);
}

/**
 * Allowlist entries may contain `*` wildcards that match a run of DNS-label characters
 * (letters, digits, hyphens — never a dot), e.g.
 * `https://luminaboard-*-myteam.vercel.app` covers every preview deployment of one project
 * without admitting other people's *.vercel.app sites.
 */
function originMatchesEntry(origin: string, entry: string): boolean {
  if (!entry.includes('*')) return origin === entry;
  const pattern = entry
    .split('*')
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('[a-z0-9-]+');
  return new RegExp(`^${pattern}$`).test(origin);
}

function isTrustProxyEnabled(): boolean {
  return process.env.TRUST_PROXY?.trim().toLowerCase() === 'true' || process.env.NODE_ENV === 'production';
}

function firstForwardedFor(header: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(header) ? header[0] : header;
  const first = raw?.split(',')[0]?.trim();
  return first || undefined;
}

function lastForwardedFor(header: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(header) ? header.join(',') : header;
  const parts = raw?.split(',').map((p) => p.trim()).filter(Boolean);
  return parts && parts.length > 0 ? parts[parts.length - 1] : undefined;
}

function hasValidProxySecret(headers: IncomingHttpHeaders): boolean {
  const expected = process.env.PROXY_SHARED_SECRET?.trim();
  const provided = headers['x-lumina-proxy-secret'];
  if (!expected || typeof provided !== 'string') return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * On Render every request comes through Cloudflare, then through a machine of Render's own, and
 * X-Forwarded-For ends with that machine: counted by it, all schools would be one visitor. Cloudflare
 * writes the visitor's address in a header of its own and lets nobody else write it.
 */
function edgeClientIp(headers: IncomingHttpHeaders): string | undefined {
  const ip = process.env.RENDER ? headers['cf-connecting-ip'] : undefined;
  return typeof ip === 'string' && isIP(ip.trim()) ? ip.trim() : undefined;
}

/** Several servers: the visitor's address, as the server that passed the request on saw it. */
const callers = new WeakMap<IncomingMessage, string>();
export const setCaller = (req: IncomingMessage, ip: string): void => void callers.set(req, ip);
/** The visitor's address of a request that no part of the app has seen yet. */
export function knownCaller(req: IncomingMessage): string {
  if (hasValidProxySecret(req.headers)) {
    const forwarded = firstForwardedFor(req.headers['x-forwarded-for']);
    if (forwarded) return forwarded;
  }
  return getUpgradeClientIp(req);
}

/**
 * The visitor's IP for rate limits and AI quotas.
 * - Requests proxied by the Vercel frontend carry a shared secret; Vercel overwrites
 *   X-Forwarded-For with the real visitor IP, so its first entry is trustworthy then.
 * - Otherwise fall back to Express's trust-proxy resolution (one hop: the platform's
 *   load balancer), which callers cannot spoof.
 */
export function getClientIp(req: Request): string {
  const passed = callers.get(req);
  if (passed) return passed;
  if (hasValidProxySecret(req.headers)) {
    const forwarded = firstForwardedFor(req.headers['x-forwarded-for']);
    if (forwarded) return forwarded;
  }
  return edgeClientIp(req.headers) || req.ip || req.socket?.remoteAddress || 'unknown';
}

/** Client IP for raw WebSocket upgrades (browsers connect straight to the backend host). */
export function getUpgradeClientIp(req: IncomingMessage): string {
  const passed = callers.get(req);
  if (passed) return passed;
  const edge = edgeClientIp(req.headers);
  if (edge) return edge;
  if (isTrustProxyEnabled()) {
    // The platform load balancer appends the address it saw as the last entry
    const forwarded = lastForwardedFor(req.headers['x-forwarded-for']);
    if (forwarded) return forwarded;
  }
  return req.socket?.remoteAddress || 'unknown';
}

export function getCorsMode(): 'allowlist' | 'same-origin' | 'dev-open' {
  if (getAllowedOriginsList().length > 0) return 'allowlist';
  return process.env.NODE_ENV === 'production' ? 'same-origin' : 'dev-open';
}

export function isOriginAllowed(origin: string | undefined, hostHeader?: string): boolean {
  if (!origin) return true;

  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }

  // Our own pages, whatever the allowlist says: it names the *other* sites that may call us.
  const hostNorm = hostHeader?.trim().toLowerCase();
  if (hostNorm && parsed.host.toLowerCase() === hostNorm) {
    return true;
  }

  const normalizedOrigin = parsed.origin.toLowerCase();
  const allowlist = getAllowedOriginsList();
  if (allowlist.length > 0) {
    return allowlist.some((entry) => originMatchesEntry(normalizedOrigin, entry));
  }

  if (process.env.NODE_ENV !== 'production') {
    return isPrivateLanHostname(parsed.hostname);
  }

  return false;
}

export function createCorsMiddleware() {
  return cors((req, callback) => {
    const origin = req.headers.origin;
    const host = req.headers.host;
    if (isOriginAllowed(origin, host)) {
      callback(null, { origin: true, credentials: true });
    } else {
      callback(new Error(`Origin "${origin}" is not allowed by CORS policy.`));
    }
  });
}

export function securityHeadersMiddleware(req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), microphone=(self)');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https:; connect-src 'self' ws: wss: https:; worker-src 'self' blob:; frame-src 'self' blob: data: https://ebooks.edu.gr; media-src 'self' blob: mediastream:; object-src 'none'; base-uri 'self'"
  );
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  if (process.env.NODE_ENV === 'production' && isHttps) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  // API responses are per-user (cookies, rooms, quotas): never let a CDN or proxy cache them
  if (req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store');
  }
  next();
}

export function getClientIdentity(req: RequestWithAuth): string {
  if (req.authUser?.id) return `user:${req.authUser.id}`;
  return `ip:${getClientIp(req)}`;
}

function consumeFixedWindow(
  buckets: Map<string, CounterBucket>,
  key: string,
  limit: number,
  windowMs: number
): { allowed: boolean; remaining: number; resetAt: number } {
  const now = Date.now();
  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    const next: CounterBucket = { count: 1, resetAt: now + windowMs };
    buckets.set(key, next);
    return { allowed: true, remaining: Math.max(0, limit - 1), resetAt: next.resetAt };
  }
  if (existing.count >= limit) {
    return { allowed: false, remaining: 0, resetAt: existing.resetAt };
  }
  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, limit - existing.count),
    resetAt: existing.resetAt,
  };
}

let shared: SharedCounts | null = null;
/** With several servers the general limit and the AI's are counted for all of them together. Signing in needs none of this: one server has all accounts. */
export function shareCounts(counts: SharedCounts | null): void {
  shared = counts;
}
/** This server's own count first: whoever is over it needs no question to the database. */
async function consumeEverywhere(buckets: Map<string, CounterBucket>, what: string, key: string, limit: number, windowMs: number): Promise<Hit> {
  const here = consumeFixedWindow(buckets, key, limit, windowMs);
  return here.allowed && shared ? (await shared.take(`${what}:${key}`, limit, windowMs)) ?? here : here;
}

/** Express does not wait for a promise: what goes wrong in one is handed on. */
const waited = (work: (req: Request, res: Response, next: NextFunction) => Promise<void>) => (req: Request, res: Response, next: NextFunction): void => void work(req, res, next).catch(next);

export const generalApiRateLimiter = waited(async (req, res, next) => {
  if (req.path === '/health') {
    next();
    return;
  }
  // A school's classes share one address. When they open, write and hand in the same paper or homework
  // within a minute, nobody may be turned away: these few paths have an allowance of their own. Marking an
  // answer of guided practice does not: a program that never ends costs too much for that.
  const writing = /^\/(?:exams\/[^/]+\/(?:about|start|mine\/[^/]+(?:\/photos\/[^/]+)?)|homework\/[^/]+(?:\/submit)?|saved\/[^/]+|tutor\/question)$/.test(req.path);
  const apiRateLimitPerMin = getRateLimitConfig().apiRateLimitPerMin * (writing ? 15 : 1);
  const key = `${getClientIdentity(req as RequestWithAuth)}${writing ? ':writing' : ''}`;
  const hit = await consumeEverywhere(minuteGeneralBuckets, 'api', key, apiRateLimitPerMin, 60 * 1000);
  res.setHeader('X-RateLimit-Limit', String(apiRateLimitPerMin));
  res.setHeader('X-RateLimit-Remaining', String(hit.remaining));
  res.setHeader('X-RateLimit-Reset', String(Math.ceil(hit.resetAt / 1000)));
  if (!hit.allowed) {
    const retryAfterSec = Math.max(1, Math.ceil((hit.resetAt - Date.now()) / 1000));
    res.setHeader('Retry-After', String(retryAfterSec));
    res.status(429).json({
      error: `API rate limit reached (${apiRateLimitPerMin} req/min). Please retry in ${retryAfterSec}s.`,
    });
    return;
  }
  next();
});

export function authRateLimiter(req: Request, res: Response, next: NextFunction): void {
  // Guessing is what this stops. A staff room signs in from one address: an attempt that worked is
  // given back, and only the total has a (higher) limit.
  const ip = getClientIp(req);
  const limit = 20, windowMs = 15 * 60 * 1000;
  const all = consumeFixedWindow(authWindowBuckets, `auth-all:${ip}`, 200, windowMs);
  const hit = all.allowed ? consumeFixedWindow(authWindowBuckets, `auth:${ip}`, limit, windowMs) : all;
  if (hit.allowed) {
    res.on('finish', () => {
      const bucket = authWindowBuckets.get(`auth:${ip}`);
      if (res.statusCode < 400 && bucket?.resetAt === hit.resetAt && bucket.count > 0) bucket.count -= 1;
    });
  }
  res.setHeader('X-RateLimit-Limit', String(limit));
  res.setHeader('X-RateLimit-Remaining', String(hit.remaining));
  res.setHeader('X-RateLimit-Reset', String(Math.ceil(hit.resetAt / 1000)));
  if (!hit.allowed) {
    const retryAfterSec = Math.max(1, Math.ceil((hit.resetAt - Date.now()) / 1000));
    res.setHeader('Retry-After', String(retryAfterSec));
    res.status(429).json({
      error: 'Too many authentication attempts. Please wait a few minutes and try again.',
    });
    return;
  }
  next();
}

let aiContextResolver: ((req: Request) => AIRunContext) | null = null;

/** Lets the server describe whose school each AI request belongs to (see aiContext.ts). */
export function setAIContextResolver(fn: (req: Request) => AIRunContext): void {
  aiContextResolver = fn;
}

/** A class shares one address with its whole school: its students are counted by class, with an allowance of their own. */
const CLASS_SHARE = 4;

/** Who the AI requests of this visitor are counted for, and how many are allowed. */
function aiAllowance(req: RequestWithAuth, ctx: AIRunContext | null) {
  const { aiRateLimitPerMin, aiDailyQuotaPerIp } = getRateLimitConfig();
  const ofClass = !req.authUser?.id && ctx?.classCode;
  const times = ofClass ? CLASS_SHARE : 1;
  return {
    key: ofClass ? `class:${ofClass}` : getClientIdentity(req),
    perMin: aiRateLimitPerMin * times,
    perDay: aiDailyQuotaPerIp * times,
    usedUp: ofClass
      ? 'This class has used today’s help from Lumina. It comes back tomorrow. Everything else works without it.'
      : req.authUser?.id
        ? `Daily server AI quota reached (${aiDailyQuotaPerIp}/day). Add your own API key in AI Settings to continue without limits.`
        : 'Today’s help from Lumina is used up for this connection. It comes back tomorrow. Exercises, hints and solutions work without it.',
  };
}
const usedToday = (key: string): number => {
  const b = dailyAiBuckets.get(key);
  return b?.dayKey === currentUtcDayKey() ? b.count : 0;
};

export const aiRateLimiter = waited(async (req, res, next) => {
  const ctx = aiContextResolver?.(req) ?? null;
  const { key, perMin, perDay, usedUp } = aiAllowance(req as RequestWithAuth, ctx);

  const minHit = await consumeEverywhere(minuteAiBuckets, 'ai', key, perMin, 60 * 1000);
  res.setHeader('X-RateLimit-Limit', String(perMin));
  res.setHeader('X-RateLimit-Remaining', String(minHit.remaining));
  res.setHeader('X-RateLimit-Reset', String(Math.ceil(minHit.resetAt / 1000)));

  if (!minHit.allowed) {
    const retryAfterSec = Math.max(1, Math.ceil((minHit.resetAt - Date.now()) / 1000));
    res.setHeader('Retry-After', String(retryAfterSec));
    res.status(429).json({
      error: `AI rate limit reached (${perMin} requests/min). Please wait ${retryAfterSec}s.`,
    });
    return;
  }

  const body = (req.body || {}) as { geminiKey?: unknown; anthropicKey?: unknown };
  const own = (k: unknown) => typeof k === 'string' && Boolean(k.trim());
  const envStatus = getEnvAIStatus();
  const day = `ai-day:${currentUtcDayKey()}:${key}`;
  const everywhere = shared ? await shared.seen(day) : null;
  const used = () => Math.max(usedToday(key), everywhere ?? 0);
  const serverHasPaidKeys = envStatus.geminiConfiguredInEnv || envStatus.anthropicConfiguredInEnv;
  if (serverHasPaidKeys && !own(body.geminiKey) && !own(body.anthropicKey) && used() >= perDay) {
    res.setHeader('Retry-After', String(Math.max(1, Math.ceil((nextUtcMidnightTs() - Date.now()) / 1000))));
    res.status(429).json({ error: usedUp });
    return;
  }

  if (!ctx) return next();
  // Counted once a request, when the site's key is really used: whatever the request says about a key of its own.
  let counted = false;
  const onCharge = () => {
    if (counted) return;
    if (used() >= perDay) throw new AIBudgetExceededError(ctx.schoolLabel, usedUp);
    dailyAiBuckets.set(key, { dayKey: currentUtcDayKey(), count: usedToday(key) + 1 });
    counted = true;
    void shared?.take(day, perDay, Math.max(1000, nextUtcMidnightTs() - Date.now()));
  };
  runWithAIContext({ ...ctx, onCharge }, next);
});

export function getClientAiQuotaStatus(req: RequestWithAuth): {
  limit: number;
  used: number;
  remaining: number;
  resetsAt: number;
} {
  const { aiDailyQuotaPerIp } = getRateLimitConfig();
  const key = getClientIdentity(req);
  const today = currentUtcDayKey();
  const bucket = dailyAiBuckets.get(key);
  const used = bucket && bucket.dayKey === today ? bucket.count : 0;
  return {
    limit: aiDailyQuotaPerIp,
    used,
    remaining: Math.max(0, aiDailyQuotaPerIp - used),
    resetsAt: nextUtcMidnightTs(),
  };
}

export function getRtcConfig(): RtcConfigResponse {
  const iceServers: RtcConfigResponse['iceServers'] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ];

  const turnRaw = process.env.WEBRTC_TURN_URLS?.trim();
  let turnConfigured = false;
  if (turnRaw) {
    const urls = turnRaw
      .split(',')
      .map((u) => u.trim())
      .filter(Boolean);
    if (urls.length > 0) {
      const username = process.env.WEBRTC_TURN_USERNAME?.trim();
      const credential = process.env.WEBRTC_TURN_CREDENTIAL?.trim();
      iceServers.push({
        urls: urls.length === 1 ? urls[0] : urls,
        ...(username ? { username } : {}),
        ...(credential ? { credential } : {}),
      });
      turnConfigured = true;
    }
  }

  return { iceServers, turnConfigured };
}
