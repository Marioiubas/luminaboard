/**
 * LuminaBoard's translations.
 *
 * Text is written in English in the code and wrapped in t(): t('Save this lesson'),
 * t('{n} questions', { n }). The English text is the key; each other language has a dictionary
 * that maps it to the translation (see ./el.ts). A missing translation shows the English text,
 * so nothing ever breaks, and `npm run i18n:check` lists what is missing.
 *
 * Changing the language reloads the page (the classroom, lesson and sign-in come back from the URL
 * and this device), so t() can be called anywhere, including in module-level label lists.
 */
import { Fragment, createElement, useSyncExternalStore, type ReactNode } from 'react';
import { el } from './el';

export type Lang = 'en' | 'el';

export const LANGUAGES: Array<{ code: Lang; label: string; speech: string; locale: string }> = [
  { code: 'el', label: 'Ελληνικά', speech: 'el-GR', locale: 'el-GR' },
  { code: 'en', label: 'English', speech: 'en-US', locale: 'en-GB' },
];

const DICTIONARIES: Record<Lang, Record<string, string> | null> = { en: null, el };
const STORAGE_KEY = 'lumina.lang';

function detect(): Lang {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'el' || saved === 'en') return saved;
  } catch {
    // storage unavailable
  }
  try {
    const url = new URLSearchParams(window.location.search).get('lang');
    if (url === 'el' || url === 'en') return url;
  } catch {
    // no window
  }
  const nav = typeof navigator !== 'undefined' ? [...(navigator.languages || []), navigator.language] : [];
  return nav.some((l) => /^el\b/i.test(l || '')) ? 'el' : 'en';
}

let current: Lang = typeof window === 'undefined' ? 'en' : detect();
const listeners = new Set<() => void>();

function applyDocumentLang(): void {
  if (typeof document !== 'undefined') document.documentElement.lang = current;
}
applyDocumentLang();

export function getLang(): Lang {
  return current;
}

/** True when this device saved a language choice (from the switcher or an earlier lesson). */
export function hasChosenLang(): boolean {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return saved === 'el' || saved === 'en';
  } catch {
    return false;
  }
}

export function setLang(next: Lang): void {
  if (next === current) return;
  current = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // storage unavailable
  }
  applyDocumentLang();
  listeners.forEach((fn) => fn());
  // Reload so every label, including lists built when the app loaded, is in the new language.
  // The short wait lets a message about the change (e.g. the lesson language) reach the server.
  if (typeof window !== 'undefined' && !(window as { __luminaNoReload?: boolean }).__luminaNoReload) {
    window.setTimeout(() => window.location.reload(), 120);
  }
}

export function useLang(): Lang {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => current,
    () => current
  );
}

/** Translates English text into the current language, filling {placeholders}. */
export function t(text: string, vars?: Record<string, string | number>): string {
  const dict = DICTIONARIES[current];
  let out = (dict && dict[text]) || text;
  if (vars) {
    out = out.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? formatVar(vars[k]) : m));
  }
  return out;
}

/**
 * Translates a whole sentence that has marked-up parts, so word order can change between
 * languages: tx('Press {key} to draw', { key: <kbd>L</kbd> }).
 */
export function tx(text: string, parts: Record<string, ReactNode>): ReactNode {
  const out: ReactNode[] = [];
  const translated = t(text);
  let last = 0;
  translated.replace(/\{(\w+)\}/g, (match, key: string, offset: number) => {
    if (!(key in parts)) return match;
    if (offset > last) out.push(translated.slice(last, offset));
    out.push(createElement(Fragment, { key: `${key}-${offset}` }, parts[key]));
    last = offset + match.length;
    return match;
  });
  if (last < translated.length) out.push(translated.slice(last));
  return out;
}

/** Picks the singular or plural form, then translates: tn(n, '{n} note', '{n} notes'). */
export function tn(n: number, one: string, other: string, vars?: Record<string, string | number>): string {
  return t(n === 1 ? one : other, { n, ...vars });
}

function formatVar(v: string | number): string {
  return typeof v === 'number' ? formatNumber(v) : v;
}

export function locale(): string {
  return LANGUAGES.find((l) => l.code === current)?.locale || 'en-GB';
}

/** Numbers in the reader's style: 3,5 in Greek, 3.5 in English. */
export function formatNumber(n: number, opts?: Intl.NumberFormatOptions): string {
  try {
    return new Intl.NumberFormat(locale(), { maximumFractionDigits: 2, ...opts }).format(n);
  } catch {
    return String(n);
  }
}

/** A number already written out, with the reader's decimal mark: 2.5 stays or becomes 2,5. */
export const decimal = (text: string): string => (current === 'el' ? text.replace('.', ',') : text);

export function formatDate(ms: number, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }): string {
  try {
    return new Intl.DateTimeFormat(locale(), opts).format(ms);
  } catch {
    return new Date(ms).toDateString();
  }
}

/** The speech-recognition language that matches the app language. */
export function speechLangFor(lang: Lang = current): string {
  return LANGUAGES.find((l) => l.code === lang)?.speech || 'en-US';
}

/**
 * Every request to Lumina's server says which language the reader uses, so error messages and
 * AI answers come back in it.
 */
export function installLanguageHeader(): void {
  if (typeof window === 'undefined' || (window.fetch as { __lumina?: boolean }).__lumina) return;
  const original = window.fetch.bind(window);
  const patched = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const sameOrigin = url.startsWith('/') || url.startsWith(window.location.origin);
    if (!sameOrigin) return original(input, init);
    const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
    if (!headers.has('X-Lumina-Lang')) headers.set('X-Lumina-Lang', current);
    return original(input, { ...init, headers });
  }) as typeof window.fetch & { __lumina?: boolean };
  patched.__lumina = true;
  window.fetch = patched;
}
