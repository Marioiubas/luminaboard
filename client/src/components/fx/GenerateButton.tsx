import React from 'react';
import { Sparkles } from 'lucide-react';
import { ThinkingOrb } from './ThinkingOrb';
import './fx.css';
import { t as tr } from '../../i18n';

/**
 * GenerateButton — prismatic AI "generate" control.
 *
 * Ported from AnimatedWebs `rectangle-buttons` → `generate-button`: glossy
 * layered body, prismatic border, staggered letter-brightness wave, focus
 * letter burst and an illuminated sparkle icon. Re-toned from the dark
 * source to a solid tone surface that reads on white/slate-50 at h-8/h-9.
 */

export interface GenerateButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Shows ThinkingOrb + shimmer, sets aria-busy, blocks clicks. */
  loading?: boolean;
  /** Default: lucide Sparkles. */
  icon?: React.ReactNode;
  tone?: 'indigo' | 'emerald' | 'violet';
  size?: 'sm' | 'md';
  fullWidth?: boolean;
}

const cx = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(' ');

function renderLetters(text: string) {
  return Array.from(text).map((ch, i) => (
    <span key={i} className="awfx-gen__letter" style={{ ['--awfx-i' as string]: i } as React.CSSProperties}>
      {ch}
    </span>
  ));
}

export const GenerateButton = React.forwardRef<HTMLButtonElement, GenerateButtonProps>(function GenerateButton(
  {
    loading = false,
    icon,
    tone = 'indigo',
    size = 'md',
    fullWidth = false,
    className,
    children,
    onClick,
    type = 'button',
    ...rest
  },
  ref,
) {
  const content = children ?? tr('Generate');
  const text = typeof content === 'string' || typeof content === 'number' ? String(content) : null;
  const isSm = size === 'sm';
  const iconPx = isSm ? 14 : 16;

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (loading) {
      // keep focus on the control while busy, but swallow the action (and form submits)
      event.preventDefault();
      return;
    }
    onClick?.(event);
  };

  return (
    <button
      ref={ref}
      type={type}
      {...rest}
      onClick={handleClick}
      aria-busy={loading || undefined}
      aria-disabled={loading || rest.disabled || rest['aria-disabled'] || undefined}
      data-tone={tone}
      data-size={size}
      data-loading={loading ? '' : undefined}
      className={cx(
        'awfx-gen relative inline-flex select-none items-center justify-center whitespace-nowrap rounded-lg text-xs',
        isSm ? 'h-8 gap-1.5 px-3 font-medium' : 'h-9 gap-2 px-3.5 font-semibold',
        fullWidth && 'w-full',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white',
        className,
      )}
    >
      <span aria-hidden="true" className="awfx-gen__glow" />
      <span aria-hidden="true" className="awfx-gen__clip">
        <span className="awfx-gen__gloss" />
        <span className="awfx-gen__shimmer" />
      </span>
      <span aria-hidden="true" className="awfx-gen__ring" />

      <span aria-hidden="true" className="awfx-gen__icon" style={{ width: iconPx + 2, height: iconPx + 2 }}>
        {loading ? (
          <span className="awfx-gen__orbchip" style={{ width: iconPx + 2, height: iconPx + 2 }}>
            <ThinkingOrb size={iconPx} tone={tone} />
          </span>
        ) : (
          icon ?? <Sparkles width={iconPx} height={iconPx} strokeWidth={2} />
        )}
      </span>

      {text !== null ? (
        <>
          <span className="sr-only">{text}</span>
          <span aria-hidden="true" className="awfx-gen__label">
            {renderLetters(text)}
          </span>
        </>
      ) : (
        <span className="awfx-gen__label">{content}</span>
      )}
    </button>
  );
});
