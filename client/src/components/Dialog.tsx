import React, { useEffect, useRef } from 'react';

// The frame of a window that opens over the page. A screen reader hears that it is a window and what it
// is called; Escape closes the one on top; Tab stays inside it; and closing it gives the keyboard back to
// whatever opened it.

interface DialogProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'onClick'> {
  onClose: () => void;
  /** What it is called. Without it, the first heading inside is its name. */
  label?: string;
  /** A click on the dark area around it closes it too. */
  closeOnBackdrop?: boolean;
}

/** The open windows, the last one on top. */
const open: symbol[] = [];
const STOPS = 'a[href], button, input, select, textarea, summary, audio[controls], video[controls], [contenteditable="true"], [tabindex]';

export const Dialog: React.FC<DialogProps> = ({ onClose, label, closeOnBackdrop, children, ...rest }) => {
  const frame = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const me = Symbol('dialog');
    const el = frame.current!;
    const before = document.activeElement as HTMLElement | null;
    open.push(me);
    if (!label) {
      const title = el.querySelector('h1, h2, h3');
      if (title) {
        title.id ||= `dialog-${Math.random().toString(36).slice(2, 9)}`;
        el.setAttribute('aria-labelledby', title.id);
      }
    }
    if (!el.contains(before)) el.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (open[open.length - 1] !== me || e.isComposing) return;
      // A window of another kind, opened from this one, answers for itself.
      const other = (e.target as Element | null)?.closest?.('[role="dialog"]');
      if (other && other !== el) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        close.current();
      } else if (e.key === 'Tab') {
        const stops = [...el.querySelectorAll<HTMLElement>(STOPS)].filter((x) => x.tabIndex >= 0 && !x.matches(':disabled') && x.getClientRects().length > 0);
        const at = document.activeElement;
        const edge = e.shiftKey ? stops[0] : stops[stops.length - 1];
        if (!stops.length || at === edge || at === el && e.shiftKey || !el.contains(at)) {
          e.preventDefault();
          (stops.length ? (e.shiftKey ? stops[stops.length - 1] : stops[0]) : el).focus();
        }
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      open.splice(open.indexOf(me), 1);
      if (before?.isConnected && (el.contains(document.activeElement) || document.activeElement === document.body)) before.focus({ preventScroll: true });
    };
  }, []);

  return (
    <div
      ref={frame}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      tabIndex={-1}
      onClick={closeOnBackdrop ? (e) => e.target === e.currentTarget && onClose() : undefined}
      {...rest}
      className={`outline-none ${rest.className || ''}`}
    >
      {children}
    </div>
  );
};
