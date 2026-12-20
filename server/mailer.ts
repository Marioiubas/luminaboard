/**
 * Sends account emails (for now only the "confirm your email" link).
 *
 * Production uses Resend's HTTP API when RESEND_API_KEY and EMAIL_FROM are set. Without them, a
 * development server prints the link in its log so it can still be tested; a production server
 * reports that email isn't set up, and nothing is sent.
 */

export type MailResult = { sent: true; devLink?: string } | { sent: false; reason: 'not_configured' | 'failed' };

export function mailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim());
}

function isProduction(): boolean {
  return process.env.NODE_ENV === 'production';
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export function verificationEmail(params: { name: string; link: string; lang: 'el' | 'en'; domain: string | null }): {
  subject: string;
  text: string;
  html: string;
} {
  const { name, link, lang, domain } = params;
  const el = lang === 'el';
  const subject = el ? 'Επιβεβαιώστε το email σας για το Lumina' : 'Confirm your email for Lumina';
  const hello = el ? `Γεια σας ${name},` : `Hi ${name},`;
  const why = domain
    ? el
      ? `Πατήστε τον σύνδεσμο για να επιβεβαιώσετε τη διεύθυνσή σας. Μετά, η μνήμη του σχολείου θα μοιράζεται με τους άλλους εκπαιδευτικούς του ${domain}.`
      : `Open the link to confirm your address. After that, school memory is shared with the other teachers at ${domain}.`
    : el
      ? 'Πατήστε τον σύνδεσμο για να επιβεβαιώσετε τη διεύθυνσή σας.'
      : 'Open the link to confirm your address.';
  const button = el ? 'Επιβεβαίωση email' : 'Confirm email';
  const expiry = el
    ? 'Ο σύνδεσμος λήγει σε 24 ώρες. Αν δεν φτιάξατε εσείς λογαριασμό, αγνοήστε αυτό το μήνυμα.'
    : 'The link expires in 24 hours. If you didn’t create an account, you can ignore this email.';
  const text = `${hello}\n\n${why}\n\n${link}\n\n${expiry}\n`;
  const html = `<!doctype html><html><body style="font-family:Arial,Helvetica,sans-serif;color:#1e293b;line-height:1.5;max-width:520px;margin:0 auto;padding:24px">
<p>${escapeHtml(hello)}</p>
<p>${escapeHtml(why)}</p>
<p style="margin:28px 0"><a href="${escapeHtml(link)}" style="background:#4f46e5;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:bold">${escapeHtml(button)}</a></p>
<p style="font-size:13px;color:#64748b">${escapeHtml(expiry)}</p>
<p style="font-size:12px;color:#94a3b8;word-break:break-all">${escapeHtml(link)}</p>
</body></html>`;
  return { subject, text, html };
}

export async function sendMail(to: string, mail: { subject: string; text: string; html: string }, link: string): Promise<MailResult> {
  if (!mailConfigured()) {
    if (isProduction()) return { sent: false, reason: 'not_configured' };
    console.log(`[mail] (development, not sent) To ${to}: ${mail.subject}\n  ${link}`);
    return { sent: true, devLink: link };
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: process.env.EMAIL_FROM!.trim(), to: [to], subject: mail.subject, text: mail.text, html: mail.html }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      const detail = (await res.text().catch(() => '')).slice(0, 300);
      console.error(`[mail] Sending failed (${res.status}): ${detail}`);
      return { sent: false, reason: 'failed' };
    }
    return { sent: true };
  } catch (err) {
    console.error('[mail] Sending failed:', err instanceof Error ? err.message : err);
    return { sent: false, reason: 'failed' };
  }
}
