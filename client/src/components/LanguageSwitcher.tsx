import React from 'react';
import { Languages } from 'lucide-react';
import { LANGUAGES, setLang, t, useLang, type Lang } from '../i18n';

interface LanguageSwitcherProps {
  /** Compact: icon and short code only (for crowded headers). */
  compact?: boolean;
  className?: string;
  onChange?: (lang: Lang) => void;
}

/** Switches the app between Greek and English. The choice is remembered on this device. */
export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({ compact, className = '', onChange }) => {
  const lang = useLang();
  return (
    <label
      title={t('Change language')}
      className={`relative inline-flex h-8 flex-shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 ${className}`}
    >
      <Languages className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
      <span className={compact ? 'uppercase' : ''}>{compact ? lang : LANGUAGES.find((l) => l.code === lang)?.label}</span>
      <select
        aria-label={t('Language')}
        value={lang}
        onChange={(e) => {
          const next = e.target.value as Lang;
          onChange?.(next);
          setLang(next);
        }}
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        {LANGUAGES.map((l) => (
          <option key={l.code} value={l.code}>
            {l.label}
          </option>
        ))}
      </select>
    </label>
  );
};
