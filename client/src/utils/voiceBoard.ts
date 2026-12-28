import { BOARD_HEIGHT, BOARD_WIDTH, type BoardElement, type CopilotBlock, type DiagramElement, type Point, type VoiceAction } from '@shared/types';
import { layoutDiagram } from '@shared/diagram/layout';
import type { PlotChange } from '@shared/diagram/plot';
import type { DiagramLayout, DiagramSpec, GraphSpec } from '@shared/diagram/types';
import { formulaKey } from '@shared/mathText';
import { findOpenSpot } from './boardComposer';
import { getElementBounds } from './canvasRenderer';
import { drawnWith, type Instrument } from './instruments';

/**
 * Where Lumina puts what she makes, and how a graph on the board is added to. Pure functions: the
 * teacher's screen only sends what comes out of them.
 */

/** The largest a drawing is made, and how far it may shrink before it gets a slide of its own. */
const MOST = { w: 1240, h: 640, scale: 1.35 };
const LEAST = 0.55;

export interface Placed {
  x: number;
  y: number;
  scale: number;
}

/** A drawing as large as reads well, as near as possible to the middle of what is shown. Null: no room for it. */
export function placeDrawing(layout: { width: number; height: number }, taken: BoardElement[], center: Point): Placed | null {
  const full = Math.min(MOST.scale, MOST.w / Math.max(1, layout.width), MOST.h / Math.max(1, layout.height));
  for (const f of [1, 0.9, 0.8, 0.7, 0.6, 0.5]) {
    const scale = full * f;
    if (scale < LEAST && f < 1) break;
    const [w, h] = [layout.width * scale + 24, layout.height * scale + 24];
    const at = findOpenSpot(taken, w, h, { x: center.x - w / 2, y: center.y - h / 2 });
    if (at) return { x: at.x + 12, y: at.y + 12, scale };
  }
  return null;
}

/** A line of writing broken to fit the board, and the room it takes. */
export function writtenSize(text: string, size: VoiceAction['size']): { lines: string[]; fontSize: number; w: number; h: number } {
  const lines: string[] = [];
  for (const word of text.trim().split(/\s+/)) {
    const last = lines[lines.length - 1];
    if (last && (last + ' ' + word).length <= 46) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  const fontSize = size === 'large' ? 48 : size === 'small' ? 22 : lines.length > 4 ? 26 : 32;
  return { lines, fontSize, w: Math.min(1500, Math.max(...lines.map((l) => l.length)) * fontSize * 0.56 + 24), h: lines.length * fontSize * 1.3 + 24 };
}

const LINE_GAP = 22;

/** The room that lines written to the same part of the slide in one go take together, as one column. */
export function columnSize(steps: VoiceAction[], position: VoiceAction['position']): { w: number; h: number } | null {
  const lines = steps.filter((s) => s.kind === 'write_on_board' && s.position === position && s.text?.trim()).map((s) => writtenSize(s.text!, s.size));
  if (lines.length < 2) return null;
  return { w: Math.max(...lines.map((l) => l.w)), h: lines.reduce((sum, l) => sum + l.h, 0) + LINE_GAP * (lines.length - 1) };
}

/** What an instrument draws, beside what is on the slide already; where it stands when there is no room. */
export function drawnApart(it: Instrument, ink: { color: string; width: number }, taken: BoardElement[]): { it: Instrument; made: BoardElement[] } {
  const made = drawnWith(it, ink);
  const boxes = made.map(getElementBounds);
  const [x, y] = [Math.min(...boxes.map((b) => b.x)) - 12, Math.min(...boxes.map((b) => b.y)) - 12];
  const [w, h] = [Math.max(...boxes.map((b) => b.x + b.w)) + 12 - x, Math.max(...boxes.map((b) => b.y + b.h)) + 12 - y];
  const at = findOpenSpot(taken, w, h, { x, y });
  if (!at || (Math.abs(at.x - x) < 1 && Math.abs(at.y - y) < 1)) return { it, made };
  const moved = { ...it, x: Math.round(it.x + at.x - x), y: Math.round(it.y + at.y - y) };
  return { it: moved, made: drawnWith(moved, ink) };
}

/** The middle of the part of the board the teacher sees. */
export function viewCenter(view: { x: number; y: number; w: number; h: number } | undefined): Point {
  if (!view) return { x: BOARD_WIDTH / 2, y: BOARD_HEIGHT / 2 };
  const middle = (from: number, size: number, most: number) => {
    const [a, b] = [Math.max(0, from), Math.min(most, from + size)];
    return b > a ? (a + b) / 2 : most / 2;
  };
  return { x: middle(view.x, view.w, BOARD_WIDTH), y: middle(view.y, view.h, BOARD_HEIGHT) };
}

export type GraphElement = DiagramElement & { spec: GraphSpec };

/** The graph a plot goes on: the one named, else the selected one, the one last worked on, the newest. */
export function graphFor(elements: BoardElement[], pointed: { id?: string; selectedId?: string | null; touchedId?: string }): GraphElement | null {
  const graphs = elements.filter((el): el is GraphElement => el.kind === 'diagram' && el.spec.type === 'graph');
  return (
    [pointed.id, pointed.selectedId, pointed.touchedId].map((id) => (id ? graphs.find((g) => g.id === id) : undefined)).find(Boolean) ??
    graphs.reduce<GraphElement | null>((m, g) => (!m || g.createdAt >= m.createdAt ? g : m), null)
  );
}

/** What was asked, in the words of the plotting tool. */
export function plotChange(a: VoiceAction, color?: string): PlotChange {
  return {
    functions: a.functions,
    points: a.points,
    tangentAt: a.at,
    derivative: a.derivative,
    area: a.area,
    start: a.start,
    end: a.end,
    find: (['roots', 'extrema', 'intersections'] as const).filter((w) => a.find?.some((f) => f.toLowerCase().includes(w.slice(0, 6)))),
    remove: a.remove,
    xMin: a.xMin,
    xMax: a.xMax,
    yMin: a.yMin,
    yMax: a.yMax,
    color,
  };
}

/** Where the axes are in a drawing: the first arrows laid down. */
function axesAt(layout: DiagramLayout): Point | null {
  const arrows = layout.prims.filter((p) => p.t === 'line' && p.arrow === 'end') as Array<{ x1: number; y1: number; x2: number; y2: number }>;
  const x = arrows.find((l) => Math.abs(l.y1 - l.y2) < 0.5);
  const y = arrows.find((l) => Math.abs(l.x1 - l.x2) < 0.5);
  return x && y ? { x: x.x1, y: x.y1 } : null;
}

/** The same drawing with something changed: same item, size and style, and for a graph the axes stay where they were. */
export function redrawn(el: DiagramElement, spec: DiagramSpec, lang: 'el' | 'en', request?: string): DiagramElement {
  const layout = layoutDiagram(spec, { lang });
  const scale = Math.min(el.width / Math.max(1, el.layout.width), BOARD_WIDTH / Math.max(1, layout.width), BOARD_HEIGHT / Math.max(1, layout.height));
  const [before, after] = [axesAt(el.layout), axesAt(layout)];
  const [width, height] = [Math.round(layout.width * scale), Math.round(layout.height * scale)];
  const graph = spec.type === 'graph' && before && after;
  const x = graph ? el.x + (before.x - after.x) * scale : el.x + (el.width - width) / 2;
  const y = graph ? el.y + (before.y - after.y) * scale : el.y + (el.height - height) / 2;
  return {
    ...el,
    x: Math.round(Math.max(0, Math.min(BOARD_WIDTH - width, x))),
    y: Math.round(Math.max(0, Math.min(BOARD_HEIGHT - height, y))),
    width,
    height,
    spec,
    layout,
    request: request ?? el.request,
  };
}

const wordsKey = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ς/g, 'σ').replace(/[^\p{L}\p{N}]+/gu, '');

/** The same words or formula, written by Lumina a moment ago: said twice by the voice session, not wanted twice. */
export function writtenJustNow(elements: BoardElement[], what: { text?: string; latex?: string }, now = Date.now(), within = 25_000): BoardElement | undefined {
  return elements.find(
    (el) =>
      now - el.createdAt < within &&
      /^v(?:tx|math)-/.test(el.id) &&
      ((what.text && el.kind === 'text' && wordsKey(el.text) === wordsKey(what.text)) || (what.latex && el.kind === 'math' && formulaKey(el.latex) === formulaKey(what.latex)))
  );
}

/** Notes without the blocks that are already on the slide. */
export function newNotes(blocks: CopilotBlock[], elements: BoardElement[]): CopilotBlock[] {
  const texts = new Set(elements.flatMap((el) => (el.kind === 'text' ? [wordsKey(el.text)] : [])));
  const formulas = new Set(elements.flatMap((el) => (el.kind === 'math' ? [formulaKey(el.latex)] : [])));
  return blocks.filter((b) => (b.type === 'math' ? !formulas.has(formulaKey(b.content)) : !texts.has(wordsKey(b.content))));
}
