/**
 * Turns a laid-out diagram into Excalidraw element skeletons, so a diagram can be
 * broken apart and edited freely in the sketch canvas. The client passes the result
 * to Excalidraw's convertToExcalidrawElements.
 */
import type { DiagramLayout, DiagramPrim } from './types';
import { richTextToUnicode } from '../latexUnicode';

export interface SketchSkeleton {
  type: 'rectangle' | 'ellipse' | 'line' | 'arrow' | 'text';
  x: number;
  y: number;
  width?: number;
  height?: number;
  points?: Array<[number, number]>;
  text?: string;
  fontSize?: number;
  fontFamily?: number;
  textAlign?: 'left' | 'center' | 'right';
  strokeColor?: string;
  backgroundColor?: string;
  fillStyle?: 'solid' | 'hachure';
  strokeWidth?: number;
  strokeStyle?: 'solid' | 'dashed';
  roughness?: number;
  roundness?: { type: number } | null;
  startArrowhead?: 'arrow' | null;
  endArrowhead?: 'arrow' | null;
  groupIds?: string[];
}

export interface ToSketchOptions {
  /** Hand-drawn (Excalifont, rough lines) or clean (Nunito, straight lines). */
  style?: 'sketch' | 'clean';
  /** Where the diagram's top-left goes on the canvas. */
  x?: number;
  y?: number;
  /** Scale of the diagram (1 = the size it is laid out at). */
  scale?: number;
  /** All parts share this group, so they move together until ungrouped. */
  groupId?: string;
  color?: string;
}

const INK = '#1e293b';
const EXCALIFONT = 5;
const NUNITO = 6;

/** Width estimate for plain text, close to Excalifont/Nunito at that size. */
function textWidth(text: string, size: number): number {
  return Math.max(size * 0.6, [...text].filter((c) => !/[\u0300-\u036f\u20d0-\u20ff]/.test(c)).length * size * 0.55);
}

function arcPoints(cx: number, cy: number, r: number, a0: number, a1: number): Array<[number, number]> {
  const n = Math.max(6, Math.ceil((Math.abs(a1 - a0) * r) / 6));
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as [number, number];
  });
}

export function diagramToSketch(layout: DiagramLayout, opts: ToSketchOptions = {}): SketchSkeleton[] {
  const s = opts.scale ?? 1;
  const ox = opts.x ?? 0;
  const oy = opts.y ?? 0;
  const clean = opts.style === 'clean';
  const ink = opts.color || INK;
  const groupIds = opts.groupId ? [opts.groupId] : undefined;
  const X = (x: number) => ox + x * s;
  const Y = (y: number) => oy + y * s;
  const common = (c: string | undefined, w: number | undefined): Partial<SketchSkeleton> => ({
    strokeColor: c || ink,
    strokeWidth: Math.max(1, Math.min(4, Math.round((w ?? 2) * s * 2) / 2)),
    roughness: clean ? 0 : 1,
    groupIds,
  });
  const out: SketchSkeleton[] = [];

  const linear = (pts: Array<[number, number]>, base: Partial<SketchSkeleton>, extra: Partial<SketchSkeleton> = {}) => {
    if (pts.length < 2) return;
    const [x0, y0] = pts[0];
    out.push({
      type: extra.endArrowhead || extra.startArrowhead ? 'arrow' : 'line',
      x: X(x0),
      y: Y(y0),
      points: pts.map(([x, y]) => [(x - x0) * s, (y - y0) * s] as [number, number]),
      roundness: null,
      startArrowhead: null,
      endArrowhead: null,
      ...base,
      ...extra,
    });
  };

  for (const p of layout.prims as DiagramPrim[]) {
    switch (p.t) {
      case 'line': {
        const heads = {
          startArrowhead: p.arrow === 'start' || p.arrow === 'both' ? ('arrow' as const) : null,
          endArrowhead: p.arrow === 'end' || p.arrow === 'both' ? ('arrow' as const) : null,
        };
        linear([[p.x1, p.y1], [p.x2, p.y2]], common(p.c, p.w), { ...heads, strokeStyle: p.dash ? 'dashed' : 'solid' });
        break;
      }
      case 'poly': {
        const pts = p.closed ? [...p.pts, p.pts[0]] : p.pts;
        const fill = p.closed && p.fill ? { backgroundColor: p.fill, fillStyle: clean ? ('solid' as const) : ('hachure' as const) } : {};
        // A filled shape drawn without a visible outline (shading under a curve).
        const thin = (p.w ?? 2) < 0.5;
        linear(pts, { ...common(thin ? p.fill || p.c : p.c, thin ? 1 : p.w), ...fill }, {
          strokeStyle: p.dash ? 'dashed' : 'solid',
          endArrowhead: p.arrow === 'end' ? 'arrow' : null,
        });
        break;
      }
      case 'rect':
        out.push({
          type: 'rectangle',
          x: X(p.x),
          y: Y(p.y),
          width: p.w * s,
          height: p.h * s,
          roundness: p.r ? { type: 3 } : null,
          ...common(p.c, p.sw),
          ...(p.fill ? { backgroundColor: p.fill, fillStyle: clean ? 'solid' : 'hachure' } : {}),
        });
        break;
      case 'ellipse':
        out.push({
          type: 'ellipse',
          x: X(p.cx - p.rx),
          y: Y(p.cy - p.ry),
          width: p.rx * 2 * s,
          height: p.ry * 2 * s,
          ...common(p.c, p.sw),
          ...(p.fill ? { backgroundColor: p.fill, fillStyle: clean ? 'solid' : 'hachure' } : {}),
        });
        break;
      case 'arc':
        linear(arcPoints(p.cx, p.cy, p.r, p.a0, p.a1), common(p.c, p.w));
        break;
      case 'dot':
        out.push({
          type: 'ellipse',
          x: X(p.x - p.r),
          y: Y(p.y - p.r),
          width: p.r * 2 * s,
          height: p.r * 2 * s,
          ...common(p.c, 1),
          backgroundColor: p.c || ink,
          fillStyle: 'solid',
        });
        break;
      case 'label': {
        const full = richTextToUnicode(p.text);
        // The sketch fonts can't draw a combining arrow, so vector arrows become small arrow shapes.
        const vecAt: number[] = [];
        let text = '';
        for (const ch of full) {
          if (ch === '\u20D7') vecAt.push([...text].length - 1);
          else text += ch;
        }
        if (!text.trim()) break;
        const size = Math.max(10, Math.round(p.size * s * (p.bold ? 1.1 : 1)));
        const w = textWidth(text, size);
        const h = size * 1.25;
        const x = X(p.x) - (p.align === 'right' ? w : p.align === 'left' ? 0 : w / 2);
        const y = Y(p.y) - (p.base === 'top' ? 0 : p.base === 'bottom' ? h : h / 2);
        out.push({
          type: 'text',
          x,
          y,
          text,
          fontSize: size,
          fontFamily: clean ? NUNITO : EXCALIFONT,
          textAlign: p.align ?? 'center',
          strokeColor: p.c || ink,
          groupIds,
        });
        for (const idx of vecAt) {
          if (idx < 0) continue;
          const charW = size * 0.55;
          const ax = x + (w - [...text].length * charW) / 2 + idx * charW;
          out.push({
            type: 'arrow',
            x: ax,
            y: y - size * 0.05,
            points: [[0, 0], [charW * 1.05, 0]],
            strokeColor: p.c || ink,
            strokeWidth: 1,
            roughness: 0,
            roundness: null,
            startArrowhead: null,
            endArrowhead: 'arrow',
            groupIds,
          });
        }
        break;
      }
      default:
        break;
    }
  }
  return out;
}
