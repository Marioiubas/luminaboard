import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

type Spot = { x: number; y: number };
const EDGE = 12;

/**
 * A panel over the board that the teacher drags out of the way by any part that is not a control.
 * Until then it sits at the bottom left: slides begin at the top left, so that is where it hides least.
 * The place is kept from its lower left corner, so opening it grows it upwards.
 */
export const MovablePanel: React.FC<{ storageKey: string; /** Where it sits until it is dragged. */ home?: string; children: React.ReactNode } & React.HTMLAttributes<HTMLDivElement>> = ({ storageKey, home = 'left-3 top-3 lg:bottom-[76px] lg:top-auto', children, ...rest }) => {
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const [spot, setSpot] = useState<Spot | null>(() => {
    try {
      const s = JSON.parse(localStorage.getItem(storageKey) || 'null');
      return s && Number.isFinite(s.x) && Number.isFinite(s.y) ? { x: s.x, y: s.y } : null;
    } catch {
      return null;
    }
  });
  /** Inside the board area, whatever size the window or the panel has now. */
  const inside = (s: Spot): Spot => {
    const el = box.current;
    const area = el?.offsetParent as HTMLElement | null;
    if (!el || !area) return s;
    return {
      x: Math.max(EDGE, Math.min(area.clientWidth - el.offsetWidth - EDGE, s.x)),
      y: Math.max(EDGE, Math.min(area.clientHeight - el.offsetHeight - EDGE, s.y)),
    };
  };
  const settle = () =>
    setSpot((s) => {
      if (!s) return s;
      const next = inside(s);
      return next.x === s.x && next.y === s.y ? s : next;
    });
  useLayoutEffect(settle);
  useEffect(() => {
    window.addEventListener('resize', settle);
    return () => window.removeEventListener('resize', settle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      {...rest}
      ref={box}
      className={`absolute z-40 max-h-[calc(100%-24px)] ${spot ? '' : home}`}
      style={spot ? { left: spot.x, bottom: spot.y } : undefined}
      onPointerDown={(e) => {
        const el = box.current;
        if (!el || e.button !== 0 || (e.target as HTMLElement).closest('button,input,select,textarea,label,a,[contenteditable],[data-no-drag]')) return;
        const r = el.getBoundingClientRect();
        drag.current = { dx: e.clientX - r.left, dy: r.bottom - e.clientY };
        el.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const area = (box.current?.offsetParent as HTMLElement | null)?.getBoundingClientRect();
        if (!drag.current || !area) return;
        setSpot(inside({ x: e.clientX - drag.current.dx - area.left, y: area.bottom - e.clientY - drag.current.dy }));
      }}
      onPointerUp={() => {
        if (!drag.current) return;
        drag.current = null;
        try {
          if (spot) localStorage.setItem(storageKey, JSON.stringify(spot));
        } catch {
          // Private browsing: the place holds until the page is closed.
        }
      }}
      onPointerCancel={() => (drag.current = null)}
    >
      {children}
    </div>
  );
};
