import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import './fx.css';

/**
 * SplitFlapText — departure-board text reveal.
 *
 * After the AnimatedWebs "Split Flap" (`split-flap-board`): every changed
 * character clatters through a few glyphs of its own class (digits through
 * digits, letters through letters) on a hinged tile — the top leaf falls,
 * the bottom leaf lands — and tiles settle left to right within `durationMs`.
 * Re-toned from the dark board to white/slate-50 tiles with a slate hinge;
 * ink colour, size and weight come from `className`.
 *
 * One rAF loop drives every tile imperatively (no per-frame React state) and
 * only runs while a change is settling. Off-screen, hidden-tab and
 * reduced-motion updates are applied instantly.
 */

export interface SplitFlapTextProps {
  /** Animates to this text whenever it changes. */
  text: string;
  className?: string;
  /** Settle time, default 900. */
  durationMs?: number;
  onSettled?: () => void;
}

const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LOWER = 'abcdefghijklmnopqrstuvwxyz';
const DIGITS = '0123456789';
const MIXED = UPPER + DIGITS;

function poolFor(ch: string) {
  if (/[0-9]/.test(ch)) return DIGITS;
  if (/[a-z]/.test(ch)) return LOWER;
  if (/[A-Z]/.test(ch)) return UPPER;
  return MIXED;
}

const easeIn = (x: number) => x * x;
const easeOut = (x: number) => 1 - (1 - x) * (1 - x);

function setGlyph(el: Element | null | undefined, ch: string) {
  if (!el) return;
  const v = ch === ' ' ? ' ' : ch;
  if (el.textContent !== v) el.textContent = v;
}

/** Paint one tile: idle when `next` is null, otherwise mid-flip from `cur` to `next` at progress p. */
function paintTile(tile: HTMLElement, cur: string, next: string | null, p: number) {
  const parts = tile.children;
  const top = parts[1] as HTMLElement | undefined;
  const bottom = parts[2] as HTMLElement | undefined;
  const leafTop = parts[3] as HTMLElement | undefined;
  const leafBottom = parts[4] as HTMLElement | undefined;
  if (!top || !bottom || !leafTop || !leafBottom) return;

  if (next === null) {
    setGlyph(top.firstElementChild, cur);
    setGlyph(bottom.firstElementChild, cur);
    leafTop.style.visibility = 'hidden';
    leafBottom.style.visibility = 'hidden';
    if (cur === ' ') tile.setAttribute('data-blank', '');
    else tile.removeAttribute('data-blank');
    return;
  }

  tile.removeAttribute('data-blank');
  setGlyph(top.firstElementChild, next);
  setGlyph(bottom.firstElementChild, cur);
  if (p < 0.5) {
    const e = easeIn(p * 2);
    setGlyph(leafTop.firstElementChild, cur);
    leafTop.style.visibility = 'visible';
    leafTop.style.transform = `perspective(7em) rotateX(${(-90 * e).toFixed(2)}deg)`;
    leafTop.style.filter = `brightness(${(1 - 0.06 * e).toFixed(3)})`;
    leafBottom.style.visibility = 'hidden';
  } else {
    const e = easeOut((p - 0.5) * 2);
    setGlyph(leafBottom.firstElementChild, next);
    leafBottom.style.visibility = 'visible';
    leafBottom.style.transform = `perspective(7em) rotateX(${(90 * (1 - e)).toFixed(2)}deg)`;
    leafBottom.style.filter = `brightness(${(0.94 + 0.06 * e).toFixed(3)})`;
    leafTop.style.visibility = 'hidden';
  }
}

interface Plan {
  seq: string[];
  step: number;
  end: number;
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

const Tile: React.FC<{ index: number }> = ({ index }) => (
  <span className="awfx-flap__tile" data-awfx-i={index} data-blank="">
    <span className="awfx-flap__sizer">0</span>
    <span className="awfx-flap__half awfx-flap__half--top">
      <span className="awfx-flap__glyph" />
    </span>
    <span className="awfx-flap__half awfx-flap__half--bottom">
      <span className="awfx-flap__glyph" />
    </span>
    <span className="awfx-flap__leaf awfx-flap__leaf--top">
      <span className="awfx-flap__glyph" />
    </span>
    <span className="awfx-flap__leaf awfx-flap__leaf--bottom">
      <span className="awfx-flap__glyph" />
    </span>
  </span>
);

export const SplitFlapText: React.FC<SplitFlapTextProps> = ({ text, className, durationMs = 900, onSettled }) => {
  const reduced = useReducedMotion();
  const rootRef = useRef<HTMLSpanElement>(null);
  const chars = useMemo(() => Array.from(text), [text]);
  const [slots, setSlots] = useState(chars.length);
  const count = Math.max(slots, chars.length);

  /** characters currently on the board, by index */
  const shown = useRef<string[]>([]);
  const animating = useRef(false);
  const visibleRef = useRef(true);
  const finishNow = useRef<(() => void) | null>(null);
  const settledRef = useRef(onSettled);
  settledRef.current = onSettled;

  /* group tiles into nowrap words so lines only break at spaces */
  const groups = useMemo(() => {
    const out: Array<{ key: string; space: boolean; indices: number[] }> = [];
    let word: number[] = [];
    const flush = () => {
      if (word.length) out.push({ key: `w${word[0]}`, space: false, indices: word });
      word = [];
    };
    for (let i = 0; i < count; i++) {
      const ch = chars[i] ?? ' ';
      if (ch === ' ') {
        flush();
        out.push({ key: `s${i}`, space: true, indices: [i] });
      } else {
        word.push(i);
      }
    }
    flush();
    return out;
  }, [chars, count]);

  const tilesByIndex = () => {
    const map: HTMLElement[] = [];
    rootRef.current?.querySelectorAll<HTMLElement>('[data-awfx-i]').forEach((el) => {
      map[Number(el.dataset.awfxI)] = el;
    });
    return map;
  };

  /* keep idle tiles painted after any re-render (tiles can remount when word grouping changes) */
  useLayoutEffect(() => {
    if (animating.current) return;
    const tiles = tilesByIndex();
    tiles.forEach((tile, i) => paintTile(tile, shown.current[i] ?? ' ', null, 0));
  });

  /* animate whenever the text changes */
  useLayoutEffect(() => {
    const target = Array.from({ length: count }, (_, i) => chars[i] ?? ' ');
    const from = Array.from({ length: count }, (_, i) => shown.current[i] ?? ' ');
    const settle = () => {
      animating.current = false;
      finishNow.current = null;
      shown.current = target.slice(0, chars.length);
      if (count !== chars.length || slots !== chars.length) setSlots(chars.length);
      settledRef.current?.();
    };
    const paintFinal = () => {
      const tiles = tilesByIndex();
      tiles.forEach((tile, i) => paintTile(tile, target[i] ?? ' ', null, 0));
    };

    const changed: number[] = [];
    for (let i = 0; i < count; i++) if (from[i] !== target[i]) changed.push(i);

    const instant =
      reduced || changed.length === 0 || (typeof document !== 'undefined' && document.hidden) || !visibleRef.current;
    if (instant) {
      shown.current = target;
      paintFinal();
      settle();
      return undefined;
    }

    /* schedule: all changed tiles start together and settle left to right */
    const total = Math.max(120, durationMs);
    const stepTarget = Math.min(120, Math.max(45, total / 8));
    const plans: Array<Plan | null> = target.map(() => null);
    changed.forEach((index, rank) => {
      const end = changed.length === 1 ? total : total * (0.45 + (0.55 * rank) / (changed.length - 1));
      const flips = Math.max(1, Math.round(end / stepTarget));
      const pool = poolFor(target[index] !== ' ' ? target[index] : from[index]);
      const seq = [from[index]];
      for (let k = 1; k < flips; k++) {
        let c = pool[Math.floor(Math.random() * pool.length)];
        if (c === seq[seq.length - 1]) c = pool[(pool.indexOf(c) + 1) % pool.length];
        seq.push(c);
      }
      seq.push(target[index]);
      plans[index] = { seq, step: end / flips, end };
    });

    const displayed = from.slice();
    let raf = 0;
    let done = false;
    const t0 = performance.now();

    const paintAt = (elapsed: number) => {
      const tiles = tilesByIndex();
      for (let i = 0; i < count; i++) {
        const tile = tiles[i];
        const plan = plans[i];
        if (!plan) {
          displayed[i] = target[i];
          if (tile) paintTile(tile, target[i], null, 0);
          continue;
        }
        if (elapsed >= plan.end) {
          displayed[i] = target[i];
          if (tile) paintTile(tile, target[i], null, 0);
          continue;
        }
        const j = Math.min(plan.seq.length - 2, Math.floor(elapsed / plan.step));
        const p = (elapsed - j * plan.step) / plan.step;
        const cur = plan.seq[j];
        const nxt = plan.seq[j + 1];
        displayed[i] = p >= 0.5 ? nxt : cur;
        if (tile) paintTile(tile, cur, nxt, p);
      }
    };

    const complete = () => {
      if (done) return;
      done = true;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      shown.current = target;
      paintFinal();
      settle();
    };

    const frame = (now: number) => {
      raf = 0;
      const elapsed = now - t0;
      if (elapsed >= total) {
        complete();
        return;
      }
      paintAt(elapsed);
      raf = requestAnimationFrame(frame);
    };

    animating.current = true;
    finishNow.current = complete;
    paintAt(0);
    raf = requestAnimationFrame(frame);

    return () => {
      if (done) return;
      // interrupted (new text, unmount, StrictMode replay): remember what is on the board
      done = true;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      animating.current = false;
      finishNow.current = null;
      shown.current = displayed.slice();
    };
    // `count`/`slots` changes alone (post-settle shrink) must not restart the animation
  }, [text, reduced, durationMs]);

  /* off-screen boards skip the clatter; hidden tabs pause rAF on their own */
  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1];
      visibleRef.current = entry ? entry.isIntersecting : true;
      if (!visibleRef.current) finishNow.current?.();
    });
    io.observe(root);
    return () => io.disconnect();
  }, []);

  return (
    <span ref={rootRef} className={['awfx-flap', className].filter(Boolean).join(' ')}>
      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {text}
      </span>
      <span aria-hidden="true">
        {groups.map((g) =>
          g.space ? (
            <Tile key={g.key} index={g.indices[0]} />
          ) : (
            <span key={g.key} className="awfx-flap__word">
              {g.indices.map((i) => (
                <Tile key={i} index={i} />
              ))}
            </span>
          ),
        )}
      </span>
    </span>
  );
};
