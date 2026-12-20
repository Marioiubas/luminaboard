import React, { useState } from 'react';
import { CheckCircle2, Loader2, MailCheck, X } from 'lucide-react';
import { sendVerificationLink } from '../utils/authApi';
import { t as tr } from '../i18n';

/** The school a teacher's address belongs to, mirroring the server (personal mail providers have none). */
const PERSONAL_DOMAINS = new Set(
  (
    'gmail.com googlemail.com outlook.com hotmail.com live.com msn.com yahoo.com yahoo.co.uk ymail.com icloud.com me.com mac.com ' +
    'aol.com proton.me protonmail.com pm.me gmx.com gmx.de gmx.net web.de mail.com zoho.com yandex.com yandex.ru qq.com 163.com ' +
    'hey.com fastmail.com tutanota.com example.com'
  ).split(' ')
);

export function schoolDomainOf(email: string): string | null {
  const domain = email.split('@')[1]?.toLowerCase().trim();
  return domain && !PERSONAL_DOMAINS.has(domain) ? domain : null;
}

interface Props {
  email: string;
  /** The school they join once confirmed, when known. */
  schoolDomain?: string | null;
  /** banner: across the top of the home page; inline: inside a panel. */
  variant: 'banner' | 'inline';
  /** False when the server can't send email (production without a mail provider). */
  emailConfigured?: boolean;
  onDismiss?: () => void;
}

/**
 * "Confirm your email" with a button that (re)sends the link. School memory is shared with
 * colleagues only after this, so the copy says what the teacher gains.
 */
export function EmailVerifyNotice({ email, schoolDomain, variant, emailConfigured = true, onDismiss }: Props) {
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [message, setMessage] = useState<string | null>(null);
  const [devLink, setDevLink] = useState<string | null>(null);
  const domain = schoolDomain === undefined ? schoolDomainOf(email) : schoolDomain;

  const send = async () => {
    setState('sending');
    const res = await sendVerificationLink();
    if (res.sent) {
      setState('sent');
      setMessage(tr('Link sent to {email}. Open it on this device or any other.', { email }));
      setDevLink(res.devLink || null);
    } else if (res.reason === 'already_verified') {
      setState('sent');
      setMessage(tr('Your email is already confirmed. Reload the page to see it.'));
    } else {
      setState('error');
      setMessage(res.error || tr('The email couldn’t be sent. Please try again in a few minutes.'));
    }
  };

  const lead = domain
    ? tr('Confirm your email to share school memory with the other teachers at {domain}.', { domain })
    : tr('Confirm your email address so you can always get back into your account.');
  const body = !emailConfigured
    ? tr('Email isn’t set up on this server yet, so the link can’t be sent. Ask whoever runs Lumina at your school.')
    : message || tr('We sent a link to {email}. Didn’t get it? Check spam, or send it again.', { email });

  const button =
    emailConfigured && state !== 'sent' ? (
      <button
        type="button"
        data-testid="verify-email-send"
        onClick={() => void send()}
        disabled={state === 'sending'}
        className="inline-flex flex-shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
      >
        {state === 'sending' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MailCheck className="h-3.5 w-3.5" />}
        {tr('Send the link again')}
      </button>
    ) : null;

  return (
    <div
      role="status"
      data-testid={variant === 'banner' ? 'verify-email-banner' : 'verify-email-inline'}
      className={
        variant === 'banner'
          ? 'mb-4 flex flex-col gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-950 sm:flex-row sm:items-center'
          : 'mt-3 flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-950 sm:flex-row sm:items-center'
      }
    >
      <span className="flex min-w-0 flex-1 items-start gap-2">
        {state === 'sent' ? (
          <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-600" />
        ) : (
          <MailCheck className={`mt-0.5 h-4 w-4 flex-shrink-0 ${variant === 'banner' ? 'text-indigo-600' : 'text-amber-600'}`} />
        )}
        <span className="min-w-0">
          <span className="font-semibold">{lead}</span> <span className="opacity-90">{body}</span>
          {devLink && (
            <a href={devLink} data-testid="verify-email-devlink" className="ml-1 font-semibold underline">
              {tr('Open the link (development server)')}
            </a>
          )}
        </span>
      </span>
      <span className="flex items-center gap-1">
        {button}
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label={tr('Dismiss')}
            className="rounded-md p-1 text-indigo-700 hover:bg-indigo-100"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </span>
    </div>
  );
}
