import React, { useEffect, useState } from 'react';
import { AuthUser, UserRole } from '@shared/types';
import { GraduationCap, Loader2, Lock, Mail, ShieldCheck, User, X } from 'lucide-react';
import { loginAccount, registerAccount } from '../utils/authApi';
import { t } from '../i18n';
import { said } from '../utils/said';

interface AuthModalProps {
  isOpen: boolean;
  initialMode?: 'login' | 'register';
  requireAuth?: boolean;
  onClose: () => void;
  onSuccess: (user: AuthUser) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  initialMode = 'login',
  requireAuth = false,
  onClose,
  onSuccess,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [role, setRole] = useState<UserRole>('teacher');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    setError(null);
  }, [isOpen, initialMode]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'register') {
      if (name.trim().length < 2) {
        setError(t('Please enter your full name (at least 2 characters).'));
        return;
      }
      if (password.length < 8) {
        setError(t('Password must be at least 8 characters long.'));
        return;
      }
    }

    setSubmitting(true);
    try {
      const res =
        mode === 'register'
          ? await registerAccount({
              name: name.trim(),
              email: email.trim(),
              password,
              role,
            })
          : await loginAccount({
              email: email.trim(),
              password,
            });
      if (res.user) {
        onSuccess(res.user);
        onClose();
      }
    } catch (err) {
      setError(said(err, t('Authentication failed.')));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-modal space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700">
              <ShieldCheck className="h-4 w-4" />
            </span>
            <div>
              <h2 id="auth-modal-title" className="text-base font-bold text-slate-900">
                {mode === 'login' ? t('Sign In to LuminaBoard') : t('Create Your Account')}
              </h2>
              <p className="text-xs text-slate-600">
                {t('Keep your classrooms, courses, and Study Labs private across devices')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Close sign in dialog')}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {requireAuth && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            {t('This deployment requires an account to create boards, courses, or personal Study Labs. Students joining a live classroom by code do not need an account.')}
          </div>
        )}

        <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`h-8 rounded-lg text-xs font-semibold transition ${
              mode === 'login'
                ? 'bg-white text-slate-900 shadow-surface'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t('Sign In')}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`h-8 rounded-lg text-xs font-semibold transition ${
              mode === 'register'
                ? 'bg-white text-slate-900 shadow-surface'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t('Create Account')}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === 'register' && (
            <>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">{t('I am a...')}</label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'teacher', label: t('Teacher / Tutor'), desc: t('Own boards & question banks') },
                      { id: 'student', label: t('Student'), desc: t('Private Study Labs & mocks') },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setRole(item.id)}
                      className={`rounded-xl border p-2.5 text-left transition ${
                        role === item.id
                          ? 'border-indigo-600 bg-indigo-50/80 ring-1 ring-indigo-200'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                        <GraduationCap className="h-3.5 w-3.5 text-indigo-600" />
                        <span>{item.label}</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">{item.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">{t('Full Name')}</label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    aria-label={t('Full Name')}
                  placeholder={t('e.g. Dr. Elena Vance')}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">{t('Email')}</label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="email"
                required
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-label={t('Email')}
                  placeholder="you@school.edu"
                className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              {t('Password')}{' '}{mode === 'register' && <span className="font-normal text-slate-500">{t('(min 8 chars)')}</span>}
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="password"
                required
                minLength={mode === 'register' ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-label={t('Password')}
                  placeholder="••••••••"
                className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {t('Cancel')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700 transition disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{mode === 'login' ? t('Sign In') : t('Create Account')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
