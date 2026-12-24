/**
 * A practice paper goes home with its answers, sealed: nothing about practice is kept here, yet a
 * paper somebody is writing must still be marked after the questions have changed. Only this server
 * can open or make one. Without a fixed SESSION_SECRET they do not survive a restart.
 */
import crypto from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import { getSigningSecret } from '../auth';
import type { ExamPaperMade } from './paper';

type Kind = 'exam paper v1' | 'tutor question v1';
/** Each kind has its own key: one is never taken for the other. */
const key = (kind: Kind) => crypto.createHmac('sha256', getSigningSecret()).update(kind).digest();
const MAX = 600_000;

export function seal(kind: Kind, v: unknown): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(kind), iv);
  const body = Buffer.concat([c.update(gzipSync(JSON.stringify(v))), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url');
}

/** Null for anything this server did not seal. */
export function unseal<T>(kind: Kind, sealed: unknown): T | null {
  if (typeof sealed !== 'string' || sealed.length > MAX) return null;
  try {
    const all = Buffer.from(sealed, 'base64url');
    const d = crypto.createDecipheriv('aes-256-gcm', key(kind), all.subarray(0, 12), { authTagLength: 16 });
    d.setAuthTag(all.subarray(12, 28));
    return JSON.parse(gunzipSync(Buffer.concat([d.update(all.subarray(28)), d.final()])).toString()) as T;
  } catch {
    return null;
  }
}
export const sealPaper = (p: ExamPaperMade): string => seal('exam paper v1', p);
export const openPaper = (sealed: unknown): ExamPaperMade | null => unseal<ExamPaperMade>('exam paper v1', sealed);
