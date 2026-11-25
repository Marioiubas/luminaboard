import React, { useEffect, useRef, useState } from 'react';
import './fx.css';

/**
 * ThinkingOrb — a small dimensional dot sphere for "AI is thinking" states.
 *
 * Ported from the AnimatedWebs `brand-orbs` Canvas-2D engine (fibonacci
 * sphere sampling, yaw/tilt orthographic projection, z-sorted depth painter
 * and the "orb" band-shift study). No brand mark is drawn: this is the
 * generic sphere, re-toned for a light UI (deep ink dots in front, pale tint
 * behind, a soft tone-coloured core glow instead of a white bloom).
 */

export interface ThinkingOrbProps {
  /** CSS px, default 20. Tuned for 14–64. */
  size?: number;
  tone?: 'indigo' | 'emerald' | 'violet' | 'amber';
  /** Accessible label, default 'AI is thinking'. */
  label?: string;
  className?: string;
}

type RGB = readonly [number, number, number];

interface OrbPalette {
  deep: RGB;
  mid: RGB;
  soft: RGB;
  glow: RGB;
}

const PALETTES: Record<NonNullable<ThinkingOrbProps['tone']>, OrbPalette> = {
  indigo: { deep: [55, 48, 163], mid: [79, 70, 229], soft: [165, 180, 252], glow: [99, 102, 241] },
  violet: { deep: [91, 33, 182], mid: [124, 58, 237], soft: [196, 181, 253], glow: [139, 92, 246] },
  emerald: { deep: [6, 95, 70], mid: [5, 150, 105], soft: [110, 231, 183], glow: [16, 185, 129] },
  amber: { deep: [146, 64, 14], mid: [217, 119, 6], soft: [252, 211, 77], glow: [245, 158, 11] },
};

const TAU = Math.PI * 2;
const STATIC_T = 1.35;

/* fibonacci sphere point i of n → [x, y, z] on the unit sphere (brand-orbs `fib`) */
function fib(i: number, n: number): [number, number, number] {
  const ga = Math.PI * (3 - Math.sqrt(5));
  const y = 1 - (2 * (i + 0.5)) / n;
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  const th = i * ga;
  return [r * Math.cos(th), y, r * Math.sin(th)];
}

/* yaw + tilt rotation and orthographic projection (brand-orbs `proj`) */
function makeProjector(yaw: number, tilt: number, cx: number, cy: number, s: number) {
  const st = Math.sin(tilt);
  const ct = Math.cos(tilt);
  const sy = Math.sin(yaw);
  const cyw = Math.cos(yaw);
  return (x: number, y: number, z: number): [number, number, number] => {
    const px = x * cyw + z * sy;
    const pz = -x * sy + z * cyw;
    const py = y * ct - pz * st;
    const z2 = y * st + pz * ct;
    return [cx + px * s, cy - py * s, z2];
  };
}

interface Dot {
  x: number;
  y: number;
  z: number;
  r: number;
  c: string;
}

const mix = (a: number, b: number, m: number) => a + (b - a) * m;

function dotCount(size: number) {
  return Math.max(26, Math.min(110, Math.round(size * 1.45)));
}

function drawOrb(ctx: CanvasRenderingContext2D, S: number, t: number, pal: OrbPalette, n: number, dots: Dot[]) {
  const cx = S / 2;
  const cy = S / 2;
  const breath = 0.5 + 0.5 * Math.sin(t * 1.7);
  const R = (S / 2) * 0.76 * (1 + 0.045 * (breath - 0.5) * 2);

  /* soft core glow (light-UI replacement for the source's white bloom) */
  const glowA = 0.16 + 0.12 * breath;
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, S / 2);
  g.addColorStop(0, `rgba(${pal.glow[0]},${pal.glow[1]},${pal.glow[2]},${glowA})`);
  g.addColorStop(0.45, `rgba(${pal.glow[0]},${pal.glow[1]},${pal.glow[2]},${glowA * 0.42})`);
  g.addColorStop(1, `rgba(${pal.glow[0]},${pal.glow[1]},${pal.glow[2]},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);

  const p = makeProjector(t * 0.42, 0.36 + 0.1 * Math.sin(t * 0.4), cx, cy, R);
  const spacing = Math.sqrt((4 * Math.PI) / n) * R;
  /* a bright latitude band sweeps the sphere — the "orb" band-shift idea */
  const crestY = Math.sin(t * 1.15) * 0.85;

  dots.length = 0;
  for (let i = 0; i < n; i++) {
    const [ux, uy, uz] = fib(i, n);
    const wobble = 1 + 0.05 * Math.sin(t * 2.1 + i * 0.7);
    const [x, y, z] = p(ux * wobble, uy * wobble, uz * wobble);
    const dep = (z + 1) / 2;
    const dy = uy - crestY;
    const crest = Math.exp((-dy * dy) / 0.05);
    const m = Math.min(1, dep * 0.95 + crest * 0.25);
    let r = mix(pal.soft[0], pal.deep[0], m);
    let gg = mix(pal.soft[1], pal.deep[1], m);
    let b = mix(pal.soft[2], pal.deep[2], m);
    r = mix(r, pal.mid[0], crest * 0.55);
    gg = mix(gg, pal.mid[1], crest * 0.55);
    b = mix(b, pal.mid[2], crest * 0.55);
    const a = Math.min(1, 0.22 + 0.72 * dep + 0.18 * crest);
    dots.push({
      x,
      y,
      z,
      r: Math.max(0.35, spacing * (0.1 + 0.17 * dep + 0.07 * crest)),
      c: `rgba(${r | 0},${gg | 0},${b | 0},${a.toFixed(3)})`,
    });
  }

  /* painter: back to front */
  dots.sort((d1, d2) => d1.z - d2.z);
  for (const d of dots) {
    ctx.fillStyle = d.c;
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.r, 0, TAU);
    ctx.fill();
  }
}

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

export const ThinkingOrb: React.FC<ThinkingOrbProps> = ({ size = 20, tone = 'indigo', label, className }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  const S = Math.max(8, Math.round(size));
  const pal = PALETTES[tone] ?? PALETTES.indigo;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(S * dpr);
    canvas.height = Math.round(S * dpr);
    const n = dotCount(S);
    const dots: Dot[] = [];
    const speed = S < 32 ? 1.25 : 1;

    const frame = (t: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, S, S);
      drawOrb(ctx, S, t, pal, n, dots);
    };

    if (reduced) {
      frame(STATIC_T);
      return undefined;
    }

    let raf = 0;
    let visible = true;
    const loop = (now: number) => {
      raf = 0;
      frame((now / 1000) * speed);
      schedule();
    };
    const schedule = () => {
      if (!raf && visible && !document.hidden) raf = requestAnimationFrame(loop);
    };
    const stop = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    };

    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver((entries) => {
        const entry = entries[entries.length - 1];
        visible = entry ? entry.isIntersecting : true;
        if (visible) schedule();
        else stop();
      });
      io.observe(canvas);
    }
    const onVisibility = () => (document.hidden ? stop() : schedule());
    document.addEventListener('visibilitychange', onVisibility);

    frame((performance.now() / 1000) * speed);
    schedule();

    return () => {
      stop();
      io?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [S, pal, reduced]);

  const explicitLabel = label !== undefined;
  const text = label ?? 'AI is thinking';
  const rootClass = ['awfx-orb', reduced ? 'awfx-orb--pulse' : '', className ?? ''].filter(Boolean).join(' ');
  const box: React.CSSProperties = { width: S, height: S };

  /* an explicit label becomes a polite status message; the default is a labelled image */
  const a11y: React.HTMLAttributes<HTMLSpanElement> = explicitLabel
    ? { role: 'status', 'aria-live': 'polite' }
    : { role: 'img', 'aria-label': text };

  return (
    <span className={rootClass} style={box} {...a11y}>
      <canvas ref={canvasRef} className="awfx-orb__canvas" style={box} aria-hidden="true" />
      {explicitLabel ? <span className="sr-only">{text}</span> : null}
    </span>
  );
};
