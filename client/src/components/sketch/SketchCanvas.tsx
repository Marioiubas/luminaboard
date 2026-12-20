/**
 * The Excalidraw canvas used for the teacher's sketch and the students' live view.
 * This file (and Excalidraw with it) is loaded only when a sketch is opened.
 */
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from 'react';
import {
  CaptureUpdateAction,
  convertToExcalidrawElements,
  Excalidraw,
  exportToBlob,
  languages,
} from '@excalidraw/excalidraw';
import '@excalidraw/excalidraw/index.css';
import type { SketchSkeleton } from '@shared/diagram/toExcalidraw';
import { liveSketchElements } from '@shared/sketch';

// Excalidraw only lists languages whose translation is at least 85% complete, which leaves out
// Greek. Add it back: missing Greek labels fall back to English.
if (!languages.some((l) => l.code === 'el-GR')) languages.push({ code: 'el-GR', label: 'Ελληνικά' });

// Fonts come from our own site (see vite.config.ts), not a CDN.
if (typeof window !== 'undefined') {
  (window as unknown as { EXCALIDRAW_ASSET_PATH?: string }).EXCALIDRAW_ASSET_PATH = `${window.location.origin}/excalidraw-assets/`;
}

type ExcalidrawAPI = Parameters<NonNullable<React.ComponentProps<typeof Excalidraw>['excalidrawAPI']>>[0];
type SceneElements = Parameters<ExcalidrawAPI['updateScene']>[0]['elements'];

export interface SketchCanvasHandle {
  /** Elements on the canvas now (deleted ones left out). */
  getElements(): unknown[];
  /** Replaces the whole drawing (no undo step). */
  setElements(elements: unknown[], fit?: boolean): void;
  /** Adds parts in the middle of the view, selected, as one undo step. Returns how many were added. */
  insertSkeletons(parts: SketchSkeleton[], size: { width: number; height: number }): number;
  /** A PNG of the drawing (white background), at most maxSide pixels on its longest side. */
  exportPng(maxSide?: number): Promise<{ dataUrl: string; width: number; height: number } | null>;
  fit(): void;
}

interface Props {
  initialElements?: unknown[];
  /** Read-only for students: no tools, the drawing follows the teacher's. */
  viewOnly?: boolean;
  lang: 'el' | 'en';
  /** Called when the drawing (not just the view) changes. */
  onElementsChange?: (elements: unknown[]) => void;
  onReady?: () => void;
}

/** A cheap fingerprint of the drawing, so view changes (scroll, zoom, selection) don't count. */
function fingerprint(elements: readonly { id: string; version: number; isDeleted?: boolean }[]): string {
  let sum = 0;
  let n = 0;
  for (const el of elements) {
    sum = (sum * 31 + el.version + (el.isDeleted ? 7 : 0)) % 1_000_000_007;
    n++;
  }
  return `${n}:${sum}`;
}

const SketchCanvas = forwardRef<SketchCanvasHandle, Props>(function SketchCanvas(
  { initialElements, viewOnly = false, lang, onElementsChange, onReady },
  ref
) {
  const apiRef = useRef<ExcalidrawAPI | null>(null);
  const lastPrint = useRef('');
  const changeCb = useRef(onElementsChange);
  changeCb.current = onElementsChange;

  const fit = useCallback(() => {
    const api = apiRef.current;
    if (!api) return;
    const els = api.getSceneElements();
    if (els.length) api.scrollToContent(els, { fitToContent: true, animate: false });
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      getElements: () => liveSketchElements([...(apiRef.current?.getSceneElements() ?? [])] as unknown[]),
      setElements: (elements, doFit = false) => {
        const api = apiRef.current;
        if (!api) return;
        lastPrint.current = fingerprint(elements as Array<{ id: string; version: number }>);
        api.updateScene({ elements: elements as SceneElements, captureUpdate: CaptureUpdateAction.NEVER });
        if (doFit) requestAnimationFrame(fit);
      },
      insertSkeletons: (parts, size) => {
        const api = apiRef.current;
        if (!api || !parts.length) return 0;
        const st = api.getAppState();
        const zoom = st.zoom.value || 1;
        const existing = api.getSceneElements();
        let dx: number;
        let dy: number;
        if (existing.length) {
          // Beside what is already drawn, never on top of it.
          let maxX = -Infinity;
          let minY = Infinity;
          for (const el of existing) {
            maxX = Math.max(maxX, el.x + el.width);
            minY = Math.min(minY, el.y);
          }
          dx = maxX + 80;
          dy = minY;
        } else {
          dx = -st.scrollX + st.width / 2 / zoom - size.width / 2;
          dy = -st.scrollY + st.height / 2 / zoom - size.height / 2;
        }
        const moved = parts.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy }));
        const created = convertToExcalidrawElements(moved as Parameters<typeof convertToExcalidrawElements>[0], {
          regenerateIds: true,
        });
        const selected: Record<string, true> = {};
        for (const el of created) selected[el.id] = true;
        api.updateScene({
          elements: [...api.getSceneElementsIncludingDeleted(), ...created],
          appState: { selectedElementIds: selected },
          captureUpdate: CaptureUpdateAction.IMMEDIATELY,
        });
        // Bring the new drawing into view (zooming out only if it doesn't fit).
        const fits = size.width <= st.width / zoom && size.height <= st.height / zoom;
        requestAnimationFrame(() => api.scrollToContent(created, { fitToContent: !fits || existing.length > 0, animate: true }));
        return created.length;
      },
      exportPng: async (maxSide = 1600) => {
        const api = apiRef.current;
        if (!api) return null;
        const elements = api.getSceneElements();
        if (!elements.length) return null;
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const el of elements) {
          minX = Math.min(minX, el.x);
          minY = Math.min(minY, el.y);
          maxX = Math.max(maxX, el.x + el.width);
          maxY = Math.max(maxY, el.y + el.height);
        }
        const longest = Math.max(1, maxX - minX, maxY - minY);
        const scale = Math.max(0.25, Math.min(2, maxSide / (longest + 40)));
        const blob = await exportToBlob({
          elements,
          files: api.getFiles(),
          mimeType: 'image/png',
          exportPadding: 20,
          appState: { exportBackground: true, viewBackgroundColor: '#ffffff', exportScale: scale },
        });
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(blob);
        });
        const size = await new Promise<{ width: number; height: number }>((resolve) => {
          const img = new Image();
          img.onload = () => resolve({ width: img.naturalWidth / scale, height: img.naturalHeight / scale });
          img.onerror = () => resolve({ width: longest, height: longest });
          img.src = dataUrl;
        });
        return { dataUrl, ...size };
      },
      fit,
    }),
    [fit]
  );

  // Students: re-fit when the window changes size.
  useEffect(() => {
    if (!viewOnly) return;
    const onResize = () => fit();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [viewOnly, fit]);

  return (
    <Excalidraw
      excalidrawAPI={(api) => {
        apiRef.current = api;
        lastPrint.current = fingerprint(api.getSceneElements());
        onReady?.();
      }}
      initialData={{
        elements: (initialElements ?? []) as SceneElements,
        appState: { viewBackgroundColor: '#ffffff', currentItemFontFamily: 5 },
        scrollToContent: true,
      }}
      langCode={lang === 'el' ? 'el-GR' : 'en'}
      viewModeEnabled={viewOnly}
      zenModeEnabled={viewOnly}
      theme="light"
      UIOptions={{
        canvasActions: {
          loadScene: false,
          saveToActiveFile: false,
          export: false,
          saveAsImage: false,
          toggleTheme: false,
          changeViewBackgroundColor: !viewOnly,
          clearCanvas: !viewOnly,
        },
        tools: { image: false },
      }}
      onChange={(elements) => {
        const print = fingerprint(elements);
        if (print === lastPrint.current) return;
        lastPrint.current = print;
        changeCb.current?.(liveSketchElements([...elements] as unknown[]));
      }}
    />
  );
});

export default SketchCanvas;
