import { feetOnSides } from './feet';
import { sanitizeOrganised } from './organise';
import { sanitizeExact } from './exact';
import { sanitizeScene } from './scene';
import type {
  CircuitPart,
  CircuitPartKind,
  DiagramSpec,
  FlowNode,
  ForceDirection,
  ForceSpec,
  DiagramParam,
  GraphCurve,
} from './types';
import { isParamName } from './params';

/**
 * Checks and trims a diagram description written by the AI (or sent by a client). Anything
 * malformed is dropped; returns null when nothing drawable is left.
 */

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown, max = 80): string | undefined => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
const num = (v: unknown): number | undefined => {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : undefined;
};
const bool = (v: unknown): boolean | undefined => (typeof v === 'boolean' ? v : undefined);
const color = (v: unknown): string | undefined => (typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v) ? v : undefined);
const oneOf = <T extends string>(v: unknown, options: readonly T[]): T | undefined => (options.includes(v as T) ? (v as T) : undefined);

/** What one graph holds. */
export const MAX_CURVES = 8;
export const MAX_POINTS = 14;
export const MAX_LINES = 8;

const DIRS = ['up', 'down', 'left', 'right', 'normal', 'into_surface', 'along_up', 'along_down'] as const;
const PARTS: CircuitPartKind[] = ['battery', 'resistor', 'lamp', 'switch', 'switch_closed', 'ammeter', 'voltmeter', 'capacitor', 'coil', 'diode'];

function part(v: unknown): CircuitPart | null {
  const o = obj(v);
  const kind = oneOf(o.kind, PARTS);
  return kind ? { kind, label: str(o.label, 40) } : null;
}

function clampNum(v: number | undefined, min: number, max: number): number | undefined {
  return v === undefined ? undefined : Math.min(max, Math.max(min, v));
}

function sanitizeParams(raw: unknown): DiagramParam[] | undefined {
  const out: DiagramParam[] = [];
  for (const item of arr(raw).slice(0, 4)) {
    const po = obj(item);
    const name = (str(po.name, 2) || '').toLowerCase();
    if (!isParamName(name) || out.some((q) => q.name === name)) continue;
    let min = num(po.min) ?? -5;
    let max = num(po.max) ?? 5;
    if (!(max > min)) [min, max] = [-5, 5];
    const value = Math.min(max, Math.max(min, num(po.value) ?? 1));
    const step = Math.max((max - min) / 1000, Math.min((max - min) / 2, num(po.step) ?? (max - min) / 100));
    out.push({ name, value, min, max, step, label: str(po.label, 30) || undefined, unit: str(po.unit, 12) || undefined });
  }
  return out.length ? out : undefined;
}

export function sanitizeDiagramSpec(input: unknown): DiagramSpec | null {
  const o = obj(obj(input).diagram ?? input);
  const title = str(o.title, 70);
  switch (o.type) {
    case 'forces': {
      const forces = arr(o.forces)
        .map((f): ForceSpec | null => {
          const fo = obj(f);
          const label = str(fo.label, 40);
          const dir: ForceDirection | undefined = oneOf(fo.dir, DIRS) ?? num(fo.dir);
          if (!label || dir === undefined) return null;
          return { label, dir, size: num(fo.size), from: oneOf(fo.from, ['center', 'surface'] as const), color: color(fo.color) };
        })
        .filter(Boolean)
        .slice(0, 8) as ForceSpec[];
      if (!forces.length) return null;
      return {
        type: 'forces',
        title,
        body: oneOf(o.body, ['box', 'ball', 'point'] as const),
        surface: oneOf(o.surface, ['none', 'floor', 'incline', 'ceiling', 'wall'] as const),
        angle: num(o.angle),
        angleLabel: str(o.angleLabel, 30),
        forces,
        axes: bool(o.axes),
        motion: oneOf(o.motion, ['left', 'right', 'up', 'down', 'along_up', 'along_down', 'none'] as const),
        motionLabel: str(o.motionLabel, 30),
        hanging: bool(o.hanging),
      };
    }
    case 'graph': {
      const axis = (v: unknown, fallback: string) => {
        const a = obj(v);
        let min = num(a.min) ?? 0;
        let max = num(a.max) ?? 10;
        if (!(max > min)) [min, max] = [0, 10];
        return { label: str(a.label, 40) || fallback, min, max };
      };
      const curves = arr(o.curves)
        .map((c): GraphCurve | null => {
          const co = obj(c);
          const expr = str(co.expr, 160);
          // [x, y] pairs, or {x, y} objects (also {t, v}) as models sometimes write them.
          const points = arr(co.points)
            .map((p) => {
              if (Array.isArray(p)) return p.map(num);
              const po = obj(p);
              return [num(po.x ?? po.t), num(po.y ?? po.v ?? po.υ)];
            })
            .filter((p) => p.length >= 2 && p[0] !== undefined && p[1] !== undefined)
            .map((p) => [p[0], p[1]] as [number, number])
            .slice(0, 50);
          if (!expr && points.length < 2) return null;
          return { expr, points: points.length ? points : undefined, label: str(co.label, 40), dashed: bool(co.dashed), color: color(co.color), from: num(co.from), to: num(co.to), deriv: bool(co.deriv), implicit: bool(co.implicit), tangent: bool(co.tangent) };
        })
        .filter(Boolean)
        .slice(0, MAX_CURVES) as GraphCurve[];
      const shade = obj(o.shade);
      const graphPoints = arr(o.points);
      // Axes with nothing on them are not a diagram, unless empty axes were asked for: let the
      // caller ask again or explain.
      if (!curves.length && !graphPoints.length && !arr(o.lines).length && o.blank !== true) return null;
      return {
        type: 'graph',
        title,
        x: axis(o.x, 'x'),
        y: axis(o.y, 'y'),
        curves,
        points: arr(o.points)
          .map((p) => {
            const po = obj(p);
            const x = num(po.x);
            const y = num(po.y);
            return x === undefined || y === undefined ? null : { x, y, label: str(po.label, 30), guides: bool(po.guides) };
          })
          .filter(Boolean)
          .slice(0, MAX_POINTS) as Array<{ x: number; y: number }>,
        lines: arr(o.lines)
          .map((l) => {
            const lo = obj(l);
            return { x: num(lo.x), y: num(lo.y), label: str(lo.label, 30), dashed: bool(lo.dashed) };
          })
          .filter((l) => l.x !== undefined || l.y !== undefined)
          .slice(0, MAX_LINES),
        shade:
          num(shade.from) !== undefined && num(shade.to) !== undefined
            ? { curve: Math.max(0, Math.round(num(shade.curve) ?? 0)), from: num(shade.from)!, to: num(shade.to)!, label: str(shade.label, 30), and: num(shade.and) }
            : undefined,
        ticks: bool(o.ticks),
        grid: bool(o.grid),
        blank: curves.length || graphPoints.length ? undefined : bool(o.blank),
        fixed: bool(o.fixed),
        params: sanitizeParams(o.params),
      };
    }
    case 'projectile': {
      const labels = obj(o.labels);
      return {
        type: 'projectile',
        title,
        launch: o.launch === 'angled' ? 'angled' : 'horizontal',
        angle: num(o.angle),
        v0: clampNum(num(o.v0), 0.5, 200),
        height: clampNum(num(o.height), 0.1, 1000),
        g: clampNum(num(o.g), 0.5, 30),
        showVelocity: bool(o.showVelocity),
        showComponents: bool(o.showComponents),
        labels: { v0: str(labels.v0, 30), h: str(labels.h, 30), R: str(labels.R, 30), hmax: str(labels.hmax, 30), x: str(labels.x, 20), y: str(labels.y, 20) },
      };
    }
    case 'circuit': {
      const parts = arr(o.parts).map(part).filter(Boolean).slice(0, 8) as CircuitPart[];
      const branches = arr(o.branches)
        .map((b) => arr(b).map(part).filter(Boolean).slice(0, 3) as CircuitPart[])
        .filter((b) => b.length)
        .slice(0, 4);
      if (!parts.length && !branches.length) return null;
      return { type: 'circuit', title, source: part(o.source) ?? undefined, parts, branches };
    }
    case 'geometry': {
      const seen = new Set<string>();
      const points = arr(o.points)
        .map((p) => {
          const po = obj(p);
          const name = str(po.name, 6);
          const x = num(po.x);
          const y = num(po.y);
          if (!name || x === undefined || y === undefined || seen.has(name)) return null;
          seen.add(name);
          return { name, x, y, hidden: bool(po.hidden) };
        })
        .filter(Boolean)
        .slice(0, 16) as Array<{ name: string; x: number; y: number }>;
      if (points.length < 2) return null;
      return feetOnSides({
        type: 'geometry',
        title,
        points,
        segments: arr(o.segments)
          .map((s) => {
            const so = obj(s);
            const from = str(so.from, 6);
            const to = str(so.to, 6);
            return from && to ? { from, to, label: str(so.label, 30), dashed: bool(so.dashed), marks: num(so.marks) } : null;
          })
          .filter(Boolean)
          .slice(0, 20) as Array<{ from: string; to: string }>,
        polygons: arr(o.polygons)
          .map((p) => {
            const po = obj(p);
            const pts = arr(po.points).map((n) => str(n, 6)).filter(Boolean) as string[];
            return pts.length >= 3 ? { points: pts.slice(0, 10), fill: bool(po.fill) } : null;
          })
          .filter(Boolean)
          .slice(0, 4) as Array<{ points: string[] }>,
        circles: arr(o.circles)
          .map((c) => {
            const co = obj(c);
            const center = str(co.center, 6);
            return center ? { center, radius: num(co.radius), through: str(co.through, 6), label: str(co.label, 30) } : null;
          })
          .filter(Boolean)
          .slice(0, 4) as Array<{ center: string }>,
        angles: arr(o.angles)
          .map((a) => {
            const ao = obj(a);
            const at = str(ao.at, 6);
            const from = str(ao.from, 6);
            const to = str(ao.to, 6);
            return at && from && to ? { at, from, to, label: str(ao.label, 30), right: bool(ao.right) } : null;
          })
          .filter(Boolean)
          .slice(0, 8) as Array<{ at: string; from: string; to: string }>,
      });
    }
    case 'flowchart': {
      const ids = new Set<string>();
      const nodes = arr(o.nodes)
        .map((n): FlowNode | null => {
          const no = obj(n);
          const id = str(no.id, 20);
          const text = str(no.text, 90);
          if (!id || !text || ids.has(id)) return null;
          ids.add(id);
          return { id, text, shape: oneOf(no.shape, ['start', 'end', 'process', 'decision', 'io'] as const) };
        })
        .filter(Boolean)
        .slice(0, 14) as FlowNode[];
      if (!nodes.length) return null;
      return {
        type: 'flowchart',
        title,
        nodes,
        edges: arr(o.edges)
          .map((e) => {
            const eo = obj(e);
            const from = str(eo.from, 20);
            const to = str(eo.to, 20);
            return from && to && ids.has(from) && ids.has(to) ? { from, to, label: str(eo.label, 24) } : null;
          })
          .filter(Boolean)
          .slice(0, 24) as Array<{ from: string; to: string }>,
      };
    }
    case 'scene':
      return sanitizeScene(o, title);
    case 'atom':
    case 'vectors':
    case 'unitcircle':
    case 'molecule':
    case 'conic':
    case 'lens':
    case 'tree':
    case 'triangle':
    case 'mirror':
    case 'circular':
    case 'pulley':
    case 'refraction':
    case 'field':
    case 'figure':
    case 'model':
    case 'stats':
    case 'nodes':
    case 'programchart':
      return sanitizeExact(o, title);
    default:
      return sanitizeOrganised(o, title);
  }
}
