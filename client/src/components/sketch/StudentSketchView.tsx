/**
 * Students' read-only view of the teacher's sketch, shown over the board while the
 * teacher has it open and live. It can be shrunk to a small button to see the board.
 */
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Loader2, Maximize2, Minimize2, Radio } from 'lucide-react';
import type { SketchState } from '@shared/types';
import { t } from '../../i18n';
import type { SketchCanvasHandle } from './SketchCanvas';

const SketchCanvas = lazy(() => import('./SketchCanvas'));

interface Props {
  sketch: SketchState;
  lang: 'el' | 'en';
}

export function StudentSketchView({ sketch, lang }: Props) {
  const canvasRef = useRef<SketchCanvasHandle>(null);
  const [hidden, setHidden] = useState(false);
  const [ready, setReady] = useState(false);
  const [initial] = useState(sketch.elements);

  // Follow the teacher's drawing and keep all of it in view.
  useEffect(() => {
    if (ready) canvasRef.current?.setElements(sketch.elements, true);
  }, [sketch.elements, ready]);

  // A new sketch session opens full again.
  useEffect(() => {
    if (!sketch.elements.length) setHidden(false);
  }, [sketch.elements.length]);

  if (hidden) {
    return (
      <button
        type="button"
        onClick={() => setHidden(false)}
        data-testid="student-sketch-show"
        className="absolute bottom-4 right-4 z-[35] inline-flex items-center gap-2 rounded-full bg-rose-600 px-4 py-2 text-sm font-semibold text-white shadow-lg hover:bg-rose-700"
      >
        <Radio className="h-4 w-4 animate-pulse" />
        {t('Teacher’s sketch (live)')}
        <Maximize2 className="h-4 w-4" />
      </button>
    );
  }

  return (
    <div
      className="absolute inset-2 z-[35] flex flex-col overflow-hidden rounded-xl border border-slate-300 bg-white shadow-2xl"
      data-testid="student-sketch"
      role="region"
      aria-label={t('Teacher’s sketch (live)')}
    >
      <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-1.5">
        <Radio className="h-4 w-4 animate-pulse text-rose-600" />
        <span className="text-sm font-semibold text-slate-800">{t('Teacher’s sketch (live)')}</span>
        <button
          type="button"
          onClick={() => canvasRef.current?.fit()}
          className="ml-auto rounded-lg px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200"
        >
          {t('Fit to screen')}
        </button>
        <button
          type="button"
          onClick={() => {
            setReady(false);
            setHidden(true);
          }}
          data-testid="student-sketch-hide"
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200"
        >
          <Minimize2 className="h-3.5 w-3.5" />
          {t('Show the board')}
        </button>
      </div>
      <div className="relative min-h-0 flex-1">
        <Suspense
          fallback={
            <div className="flex h-full items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              {t('Opening the sketch…')}
            </div>
          }
        >
          <SketchCanvas ref={canvasRef} lang={lang} viewOnly initialElements={initial} onReady={() => setReady(true)} />
        </Suspense>
      </div>
    </div>
  );
}
