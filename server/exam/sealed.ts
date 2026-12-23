/**
 * A practice paper goes home with its answers, sealed: nothing about practice is kept here, yet a
 * paper somebody is writing must still be marked after the questions have changed. Only this server
 * can open or make one. Without a fixed SESSION_SECRET they do not survive a restart.
 */
import crypto from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import { getSigningSecret } from '../auth';
import type { ExamPaperMade } from './paper';

const key = () => crypto.createHmac('sha256', getSigningSecret()).update('exam paper v1').digest();
const MAX = 600_000;

export function sealPaper(p: ExamPaperMade): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const body = Buffer.concat([c.update(gzipSync(JSON.stringify(p))), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url');
}

/** Null for anything this server did not seal. */
export function openPaper(sealed: unknown): ExamPaperMade | null {
  if (typeof sealed !== 'string' || sealed.length > MAX) return null;
  try {
    const all = Buffer.from(sealed, 'base64url');
    const d = crypto.createDecipheriv('aes-256-gcm', key(), all.subarray(0, 12), { authTagLength: 16 });
    d.setAuthTag(all.subarray(12, 28));
    return JSON.parse(gunzipSync(Buffer.concat([d.update(all.subarray(28)), d.final()])).toString()) as ExamPaperMade;
  } catch {
    return null;
  }
}
