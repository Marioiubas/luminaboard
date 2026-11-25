import React, { useCallback, useEffect, useRef, useState } from 'react';
import './fx.css';

/**
 * PrismCard — tilt + cursor spotlight card wrapper.
 *
 * Port of the AnimatedWebs "Prism Cards" (`tilt-glass-cards`) interaction:
 * pointer-driven 3D tilt eased with a rAF lerp, a radial spotlight that
 * follows the cursor and a prismatic hairline that brightens near it.
 * Re-toned for light surfaces: the spotlight is a faint indigo wash under the
 * content, the edge is an indigo→violet→sky hairline.
 *
 * The loop only runs while the pointer is over the card or the tilt is
 * settling back; nothing animates at rest. Touch pointers never tilt.
 */

export interface PrismCardProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Max tilt in degrees, default 6. */
  tiltMax?: number;
  /** Default 'rgba(79,70,229,0.16)'. */
  spotlightColor?: string;
  /** Turns off tilt + spotlight. */
  disabled?: boolean;
  children?: React.ReactNode;
}

const LERP = 0.16; // per 60fps frame

function useReducedMotion() {
  const [reduced, setReduced] = useState(
    () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  );
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return reduced;
}

export const PrismCard: React.FC<PrismCardProps> = ({
  tiltMax = 6,
  spotlightColor = 'rgba(79,70,229,0.16)',
  disabled = false,
  className,
  style,
  children,
  onPointerEnter,
  onPointerMove,
  onPointerLeave,
  onPointerCancel,
  ...rest
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const tiltEnabled = !disabled && !reduced && tiltMax > 0;

  const sim = useRef({ tx: 0, ty: 0, rx: 0, ry: 0, persp: 900, raf: 0, last: 0, active: false });
  const baseTransform = useRef<string | undefined>(undefined);
  baseTransform.current = typeof style?.transform === 'string' ? style.transform : undefined;

  const applyRest = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.transform = baseTransform.current ?? '';
    el.style.willChange = '';
  }, []);

  const tick = useCallback(
    (now: number) => {
      const s = sim.current;
      const el = ref.current;
      s.raf = 0;
      if (!el) return;
      const dt = s.last ? Math.min(64, now - s.last) : 16.67;
      s.last = now;
      const k = 1 - Math.pow(1 - LERP, dt / 16.67);
      s.rx += (s.tx - s.rx) * k;
      s.ry += (s.ty - s.ry) * k;
      const settled = Math.abs(s.tx - s.rx) < 0.01 && Math.abs(s.ty - s.ry) < 0.01;
      if (settled) {
        s.rx = s.tx;
        s.ry = s.ty;
        s.last = 0;
      }
      if (settled && s.tx === 0 && s.ty === 0) {
        applyRest();
        return;
      }
      const base = baseTransform.current ? ` ${baseTransform.current}` : '';
      el.style.transform = `perspective(${s.persp}px) rotateX(${s.rx.toFixed(3)}deg) rotateY(${s.ry.toFixed(3)}deg)${base}`;
      if (!settled) s.raf = requestAnimationFrame(tick);
    },
    [applyRest],
  );

  const kick = useCallback(() => {
    const s = sim.current;
    if (s.raf || (typeof document !== 'undefined' && document.hidden)) return;
    if (ref.current) ref.current.style.willChange = 'transform';
    s.raf = requestAnimationFrame(tick);
  }, [tick]);

  const release = useCallback(() => {
    const s = sim.current;
    s.active = false;
    s.tx = 0;
    s.ty = 0;
    ref.current?.removeAttribute('data-awfx-active');
    kick();
  }, [kick]);

  const track = (event: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || disabled || event.pointerType === 'touch') return;
    const s = sim.current;
    const rect = el.getBoundingClientRect();
    // layout size + projected centre: stable while the card is tilted or the page scrolls
    const w = el.offsetWidth || rect.width || 1;
    const h = el.offsetHeight || rect.height || 1;
    const px = Math.min(1, Math.max(0, (event.clientX - (rect.left + rect.width / 2)) / w + 0.5));
    const py = Math.min(1, Math.max(0, (event.clientY - (rect.top + rect.height / 2)) / h + 0.5));
    el.style.setProperty('--awfx-mx', `${(px * 100).toFixed(2)}%`);
    el.style.setProperty('--awfx-my', `${(py * 100).toFixed(2)}%`);
    if (!s.active) {
      s.active = true;
      el.setAttribute('data-awfx-active', '');
    }
    if (tiltEnabled) {
      s.persp = Math.round(Math.max(800, Math.max(w, h) * 2.6));
      s.ty = (px - 0.5) * 2 * tiltMax;
      s.tx = -(py - 0.5) * 2 * tiltMax;
      kick();
    }
  };

  const handleEnter = (event: React.PointerEvent<HTMLDivElement>) => {
    onPointerEnter?.(event);
    track(event);
  };
  const handleMove = (event: React.PointerEvent<HTMLDivElement>) => {
    onPointerMove?.(event);
    track(event);
  };
  const handleLeave = (event: React.PointerEvent<HTMLDivElement>) => {
    onPointerLeave?.(event);
    release();
  };
  const handleCancel = (event: React.PointerEvent<HTMLDivElement>) => {
    onPointerCancel?.(event);
    release();
  };

  /* reset when tilt is switched off (disabled / reduced motion) and on unmount */
  useEffect(() => {
    if (tiltEnabled) return undefined;
    const s = sim.current;
    if (s.raf) cancelAnimationFrame(s.raf);
    s.raf = 0;
    s.tx = s.ty = s.rx = s.ry = 0;
    s.last = 0;
    applyRest();
    if (disabled) {
      s.active = false;
      ref.current?.removeAttribute('data-awfx-active');
    }
    return undefined;
  }, [tiltEnabled, disabled, applyRest]);

  useEffect(() => {
    const onVisibility = () => {
      if (!document.hidden) return;
      const s = sim.current;
      if (s.raf) cancelAnimationFrame(s.raf);
      s.raf = 0;
      s.active = false;
      s.tx = s.ty = s.rx = s.ry = 0;
      s.last = 0;
      ref.current?.removeAttribute('data-awfx-active');
      applyRest();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      const s = sim.current;
      if (s.raf) cancelAnimationFrame(s.raf);
      s.raf = 0;
    };
  }, [applyRest]);

  const mergedStyle = { ...style, ['--awfx-spot' as string]: spotlightColor } as React.CSSProperties;

  return (
    <div
      {...rest}
      ref={ref}
      className={['awfx-prism', className].filter(Boolean).join(' ')}
      style={mergedStyle}
      onPointerEnter={handleEnter}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      onPointerCancel={handleCancel}
    >
      {children}
      {/* overlays go last so `space-y-*` / first-child styles on the content are unaffected */}
      {!disabled && <span aria-hidden="true" className="awfx-prism__spot" />}
      {!disabled && <span aria-hidden="true" className="awfx-prism__edge" />}
    </div>
  );
};
