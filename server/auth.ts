import crypto from 'node:crypto';
import type { Express, NextFunction, Request, RequestHandler, Response } from 'express';
import type { AuthStatusResponse, AuthUser, UserRole } from '../shared/types';
import { luminaDb, type ViewerScope } from './db';
import { isOriginAllowed, type RequestWithAuth } from './security';
import { mailConfigured, sendMail, verificationEmail, type MailResult } from './mailer';
import { isPlainEmail, schoolDomainOf } from '../shared/schoolDomain';
import { requestLanguage } from './i18n';

const COOKIE_NAME = 'lumina_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
const VERIFY_RESEND_MS = 60 * 1000;

/**
 * Where the "confirm your email" link points: the app the teacher is using. On the live site only an
 * address from the settings counts, never one the request brings with it: the link goes to somebody's
 * mailbox and must not lead to another site. Null when no setting says where the app lives.
 */
function appOrigin(req: Request): string | null {
  const setting = (name: string) => process.env[name]?.trim().replace(/\/+$/, '');
  const configured = setting('PUBLIC_APP_URL');
  if (configured) return configured;
  const live = process.env.NODE_ENV === 'production';
  const origin = req.headers.origin;
  if (origin && isOriginAllowed(origin, live ? undefined : req.headers.host)) {
    try {
      return new URL(origin).origin;
    } catch {
      /* fall through */
    }
  }
  if (live) return setting('RENDER_EXTERNAL_URL') || null;
  const proto = req.secure || req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
  return `${proto}://${req.headers.host}`;
}

export type VerificationSendResult =
  | (MailResult & { retryInSec?: undefined })
  | { sent: false; reason: 'too_soon'; retryInSec: number }
  | { sent: false; reason: 'already_verified' };

/** Makes a fresh link for the account and emails it. */
export async function sendVerificationEmail(
  req: Request,
  user: { id: string; email: string; name: string; emailVerified?: boolean },
  opts: { force?: boolean } = {}
): Promise<VerificationSendResult> {
  if (user.emailVerified) return { sent: false, reason: 'already_verified' };
  const last = luminaDb.lastEmailVerificationAt(user.id);
  if (!opts.force && last && Date.now() - last < VERIFY_RESEND_MS) {
    return { sent: false, reason: 'too_soon', retryInSec: Math.ceil((VERIFY_RESEND_MS - (Date.now() - last)) / 1000) };
  }
  if (!mailConfigured() && process.env.NODE_ENV === 'production') return { sent: false, reason: 'not_configured' };
  const origin = appOrigin(req);
  if (!origin) {
    console.warn('[mail] No link was sent: set PUBLIC_APP_URL to the address of the app.');
    return { sent: false, reason: 'not_configured' };
  }
  const rawToken = crypto.randomBytes(32).toString('base64url');
  luminaDb.createEmailVerification(hashSessionToken(rawToken), user.id, user.email, Date.now() + VERIFY_TTL_MS);
  const link = `${origin}/verify-email?token=${encodeURIComponent(rawToken)}`;
  const lang = requestLanguage(req) === 'el' ? 'el' : 'en';
  const mail = verificationEmail({ name: user.name, link, lang, domain: schoolDomainOf(user.email) });
  return sendMail(user.email, mail, link);
}

// Ephemeral fallback secret for local dev when SESSION_SECRET is unset
const EPHEMERAL_DEV_SECRET = crypto.randomBytes(32).toString('hex');

export function isRequireAuthEnabled(): boolean {
  return process.env.REQUIRE_AUTH?.trim().toLowerCase() === 'true';
}

export function isSessionSecretConfigured(): boolean {
  return Boolean(process.env.SESSION_SECRET?.trim());
}

export function getSigningSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === 'production') {
    console.warn(
      '[auth] SESSION_SECRET is not set in production — sessions will reset if the server restarts.'
    );
  }
  return EPHEMERAL_DEV_SECRET;
}

/** Off the main thread: a room full of teachers signing in must not hold up a class. */
const derive = (password: string, salt: string): Promise<Buffer> =>
  new Promise((resolve, reject) => crypto.scrypt(password, salt, 64, (err, key) => (err ? reject(err) : resolve(key))));

async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = (await derive(password, salt)).toString('hex');
  return `${salt}:${derived}`;
}

async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derived = await derive(password, salt);
    if (keyBuf.length !== derived.length) return false;
    return crypto.timingSafeEqual(keyBuf, derived);
  } catch {
    return false;
  }
}

function signToken(rawToken: string): string {
  const hmac = crypto.createHmac('sha256', getSigningSecret()).update(rawToken).digest('hex');
  return `${rawToken}.${hmac}`;
}

function verifySignedToken(signedValue: string): string | null {
  const dotIdx = signedValue.indexOf('.');
  if (dotIdx <= 0) return null;
  const rawToken = signedValue.slice(0, dotIdx);
  const sigHex = signedValue.slice(dotIdx + 1);
  if (!rawToken || !sigHex) return null;
  const expectedHex = crypto.createHmac('sha256', getSigningSecret()).update(rawToken).digest('hex');
  try {
    const actualBuf = Buffer.from(sigHex, 'hex');
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (actualBuf.length !== expectedBuf.length) return null;
    return crypto.timingSafeEqual(actualBuf, expectedBuf) ? rawToken : null;
  } catch {
    return null;
  }
}

function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function buildCookieHeader(req: Request, signedValue: string, maxAgeSeconds: number): string {
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(signedValue)}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ];
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  if (isHttps) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function attachAuthUser(req: Request, _res: Response, next: NextFunction): void {
  const authReq = req as RequestWithAuth;
  authReq.authUser = null;

  const cookies = parseCookies(req.headers.cookie);
  const signedCookie = cookies[COOKIE_NAME];
  if (!signedCookie) {
    next();
    return;
  }

  const rawToken = verifySignedToken(signedCookie);
  if (!rawToken) {
    next();
    return;
  }

  const user = luminaDb.getAuthSession(hashSessionToken(rawToken));
  authReq.authUser = user || null;
  next();
}

export function requireAuthIfEnabled(req: Request, res: Response, next: NextFunction): void {
  const authReq = req as RequestWithAuth;
  if (isRequireAuthEnabled() && !authReq.authUser) {
    res.status(401).json({
      error: 'Authentication required. Please sign in to create or access workspaces.',
    });
    return;
  }
  next();
}

export function getViewerScope(req: Request): ViewerScope {
  const authReq = req as RequestWithAuth;
  return {
    userId: authReq.authUser?.id || null,
    strict: isRequireAuthEnabled(),
  };
}

export function canMutateOwnedResource(ownerUserId: string | null, user: AuthUser | null): boolean {
  if (!ownerUserId) {
    return !isRequireAuthEnabled() || Boolean(user);
  }
  return Boolean(user && ownerUserId === user.id);
}

/** What was sent, if it is text: anything else counts as left empty. */
const textField = (value: unknown): string => (typeof value === 'string' ? value : '');

export function registerAuthRoutes(app: Express, authLimiter: RequestHandler): void {
  app.get('/api/auth/me', (req, res) => {
    const authReq = req as RequestWithAuth;
    const payload: AuthStatusResponse = {
      user: authReq.authUser || null,
      requireAuth: isRequireAuthEnabled(),
      emailConfigured: mailConfigured() || process.env.NODE_ENV !== 'production',
    };
    res.json(payload);
  });

  app.post('/api/auth/register', authLimiter, async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;

    const email = textField(body.email).trim().toLowerCase();
    const name = textField(body.name).replace(/\s+/g, ' ').trim();
    const password = textField(body.password);
    const role: UserRole = body.role === 'student' ? 'student' : 'teacher';

    if (!isPlainEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (!name || name.length < 2) {
      res.status(400).json({ error: 'Please enter your name (at least 2 characters).' });
      return;
    }
    // It is written in the email, which goes to whoever has the address.
    if (name.length > 80) {
      res.status(400).json({ error: 'Your name can have up to 80 characters.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }

    if (luminaDb.findUserByEmail(email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const passwordHash = await hashPassword(password);
    // Pressed twice: the first one made the account meanwhile.
    if (luminaDb.findUserByEmail(email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    const user = luminaDb.createUser({
      id: `usr-${crypto.randomUUID().slice(0, 12)}`,
      email,
      name,
      role,
      passwordHash,
    });

    const rawToken = crypto.randomBytes(32).toString('hex');
    luminaDb.createAuthSession(hashSessionToken(rawToken), user.id, Date.now() + SESSION_TTL_MS);
    res.setHeader('Set-Cookie', buildCookieHeader(req, signToken(rawToken), SESSION_TTL_MS / 1000));
    // Teachers get the confirmation link straight away; it is what shares school memory.
    let verification: VerificationSendResult | undefined;
    if (role === 'teacher') {
      verification = await sendVerificationEmail(req, user).catch(() => ({ sent: false, reason: 'failed' }) as const);
    }
    res.status(201).json({ user, requireAuth: isRequireAuthEnabled(), verification });
  });

  app.post('/api/auth/login', authLimiter, async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const email = textField(body.email).trim().toLowerCase();
    const password = textField(body.password);

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const existing = luminaDb.findUserByEmail(email);
    if (!existing || !(await verifyPassword(password, existing.passwordHash))) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    luminaDb.createAuthSession(hashSessionToken(rawToken), existing.id, Date.now() + SESSION_TTL_MS);
    res.setHeader('Set-Cookie', buildCookieHeader(req, signToken(rawToken), SESSION_TTL_MS / 1000));

    const user: AuthUser = {
      id: existing.id,
      email: existing.email,
      name: existing.name,
      role: existing.role,
      createdAt: existing.createdAt,
      emailVerified: existing.emailVerified,
    };
    res.json({ user, requireAuth: isRequireAuthEnabled() });
  });

  app.post('/api/auth/verify-email/send', authLimiter, async (req, res) => {
    const user = (req as RequestWithAuth).authUser;
    if (!user) {
      res.status(401).json({ error: 'Sign in to confirm your email.' });
      return;
    }
    const result = await sendVerificationEmail(req, user);
    if (result.sent) {
      res.json(result);
      return;
    }
    const message =
      result.reason === 'already_verified'
        ? 'Your email is already confirmed.'
        : result.reason === 'too_soon'
          ? 'A link was just sent. Please wait a minute before asking for another.'
          : result.reason === 'not_configured'
            ? 'Email isn’t set up on this server yet, so the link can’t be sent. Ask whoever runs Lumina at your school.'
            : 'The email couldn’t be sent. Please try again in a few minutes.';
    res.status(result.reason === 'already_verified' ? 200 : result.reason === 'too_soon' ? 429 : 503).json({ ...result, error: message });
  });

  app.post('/api/auth/verify-email', authLimiter, (req, res) => {
    const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    if (!token || token.length > 200) {
      res.status(400).json({ error: 'This confirmation link isn’t valid.' });
      return;
    }
    const result = luminaDb.consumeEmailVerification(hashSessionToken(token));
    if ('error' in result) {
      res.status(400).json({
        error:
          result.error === 'expired'
            ? 'This confirmation link has expired. Sign in and ask for a new one.'
            : 'This confirmation link isn’t valid or was already used. Sign in and ask for a new one.',
        reason: result.error,
      });
      return;
    }
    const user = luminaDb.findUserById(result.userId);
    res.json({ ok: true, user: user || null, schoolDomain: user ? schoolDomainOf(user.email) : null });
  });

  app.post('/api/auth/logout', (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    const signedCookie = cookies[COOKIE_NAME];
    if (signedCookie) {
      const rawToken = verifySignedToken(signedCookie);
      if (rawToken) {
        luminaDb.deleteAuthSession(hashSessionToken(rawToken));
      }
    }
    res.setHeader('Set-Cookie', buildCookieHeader(req, '', 0));
    res.json({ ok: true });
  });
}
