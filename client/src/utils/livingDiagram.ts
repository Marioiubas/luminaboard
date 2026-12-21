import { layoutDiagram } from '@shared/diagram/layout';
import { diagramParams, resolveParamName, setDiagramParam } from '@shared/diagram/params';
import type { DiagramParam } from '@shared/diagram/types';
import type { BoardElement, DiagramElement } from '@shared/types';
import { getLang } from '../i18n';

/** The diagram drawn again with one number changed, at the same place and scale. */
export function withDiagramParam(el: DiagramElement, name: string, value: number): DiagramElement | null {
  const spec = setDiagramParam(el.spec, name, value);
  if (!spec) return null;
  const layout = layoutDiagram(spec, { lang: getLang() === 'en' ? 'en' : 'el' });
  const scale = el.width / Math.max(1, el.layout.width);
  return { ...el, spec, layout, width: Math.round(layout.width * scale), height: Math.round(layout.height * scale) };
}

export function liveParamsOf(el: BoardElement | null | undefined): DiagramParam[] {
  return el && el.kind === 'diagram' ? diagramParams(el.spec) : [];
}

/**
 * The diagram a spoken «κάνε το α 3» means: the one named, else the selected one, else the only
 * diagram on the slide that has that number.
 */
export function pickLiveDiagram(elements: BoardElement[], opts: { id?: string; selectedId?: string | null; param?: string }): { el: DiagramElement; name: string } | null {
  const live = elements.filter((e): e is DiagramElement => e.kind === 'diagram' && diagramParams(e.spec).length > 0);
  const tryOne = (el: DiagramElement | undefined) => {
    if (!el) return null;
    const name = resolveParamName(el.spec, opts.param || '');
    return name ? { el, name } : null;
  };
  if (opts.id) return tryOne(live.find((e) => e.id === opts.id));
  const selected = tryOne(live.find((e) => e.id === opts.selectedId));
  if (selected) return selected;
  const matches = live.map(tryOne).filter(Boolean) as Array<{ el: DiagramElement; name: string }>;
  return matches.length === 1 ? matches[0] : matches[matches.length - 1] || null;
}

/**
 * Sweeps a parameter from one value to another, redrawing about 12 times a second. Returns a
 * function that stops it (leaving the diagram where it got to).
 */
export function sweepDiagramParam(
  el: DiagramElement,
  name: string,
  from: number,
  to: number,
  seconds: number,
  draw: (next: DiagramElement) => void,
  onDone?: (last: DiagramElement) => void
): () => void {
  const start = performance.now();
  let last = el;
  let stopped = false;
  let lastSent = 0;
  const tick = (now: number) => {
    if (stopped) return;
    const k = Math.min(1, (now - start) / (seconds * 1000));
    if (now - lastSent >= 80 || k >= 1) {
      lastSent = now;
      // Ease in and out, so the class can follow the start and the end.
      const eased = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      const next = withDiagramParam(last, name, from + (to - from) * eased);
      if (next) {
        last = next;
        draw(next);
      }
    }
    if (k < 1) requestAnimationFrame(tick);
    else onDone?.(last);
  };
  requestAnimationFrame(tick);
  return () => {
    stopped = true;
  };
}
