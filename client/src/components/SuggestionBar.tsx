import React from 'react';
import { CircleHelp, Sparkles, X } from 'lucide-react';
import { t } from '../i18n';

interface Props {
  /** Whole sentences, "Lumina, …": shown without the name, run with it. */
  say: string[];
  /** The Live lesson panel is out: stay to the right of it. */
  besidePanel: boolean;
  onSay: (sentence: string) => void;
  onMore: () => void;
  onHide: () => void;
}

/** What to ask Lumina for right now, under the slide: said aloud, or tapped. */
export const SuggestionBar: React.FC<Props> = ({ say, besidePanel, onSay, onMore, onHide }) => (
  <div
    className={`pointer-events-none absolute bottom-[76px] max-xl:bottom-[116px] right-3 z-30 hidden justify-center lg:flex ${besidePanel ? 'left-[444px]' : 'left-3'}`}
  >
    <div
      role="group"
      aria-label={t('Ideas for Lumina')}
      data-testid="suggestions"
      className="pointer-events-auto flex min-w-0 max-w-full items-center gap-1 rounded-xl border border-violet-200 bg-white/95 p-1 text-xs shadow-float backdrop-blur"
    >
      <span className="flex flex-shrink-0 items-center gap-1 pl-2 pr-1 font-semibold text-violet-800">
        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
        {t('Say or tap:')}
      </span>
      {say.map((s) => {
        const short = s.replace(/^[^,]+,\s*/, '');
        return (
          <button
            key={s}
            type="button"
            onClick={() => onSay(s)}
            title={s}
            className="h-7 min-w-0 truncate rounded-lg bg-violet-50 px-2.5 font-medium text-violet-900 hover:bg-violet-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
          >
            {short.charAt(0).toUpperCase() + short.slice(1)}
          </button>
        );
      })}
      <button type="button" onClick={onMore} title={t('What can I say?')} aria-label={t('What can I say?')} className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg text-violet-700 hover:bg-violet-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500">
        <CircleHelp className="h-3.5 w-3.5" />
      </button>
      <button type="button" onClick={onHide} title={t('Hide the ideas')} aria-label={t('Hide the ideas')} className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500">
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  </div>
);
