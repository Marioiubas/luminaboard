import { Point, ShapeElement, StrokeElement } from '@shared/types';

/**
 * "Hold to snap" shape recognition: when a teacher finishes a pen stroke and holds still,
 * rough lines, circles and polygons are replaced by clean geometry. Returns null when the
 * stroke does not look like a deliberate shape, so ordinary handwriting is never touched.
 */
export type RecognizedInk =
  | { kind: 'shape'; element: ShapeElement }
  | { kind: 'polygon'; element: StrokeElement };

function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function perpendicularDistance(p: Point, a: Point, b: Point): number {
  const len = dist(a, b);
  if (len === 0) return dist(p, a);
  return Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / len;
}

/** Ramer–Douglas–Peucker polyline simplification. */
function simplify(points: Point[], epsilon: number): Point[] {
  if (points.length < 3) return points.slice();
  let maxDist = 0;
  let index = 0;
  const first = points[0];
  const last = points[points.length - 1];
  for (let i = 1; i < points.length - 1; i++) {
    const d = perpendicularDistance(points[i], first, last);
    if (d > maxDist) {
      maxDist = d;
      index = i;
    }
  }
  if (maxDist > epsilon) {
    const left = simplify(points.slice(0, index + 1), epsilon);
    const right = simplify(points.slice(index), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

function pathLength(points: Point[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += dist(points[i - 1], points[i]);
  return total;
}

export function recognizeInkShape(stroke: StrokeElement): RecognizedInk | null {
  const pts = stroke.points;
  if (stroke.tool !== 'pen' || pts.length < 6) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  const w = maxX - minX;
  const h = maxY - minY;
  const diag = Math.hypot(w, h);
  if (diag < 48) return null; // too small: probably a letter or a dot

  const base = {
    id: stroke.id,
    color: stroke.color,
    width: stroke.width,
    createdAt: stroke.createdAt,
  };
  const first = pts[0];
  const last = pts[pts.length - 1];
  const length = pathLength(pts);

  // 1. Straight line: every point hugs the chord between the endpoints.
  const chord = dist(first, last);
  if (chord > 40 && length / chord < 1.12) {
    const maxDev = Math.max(...pts.map((p) => perpendicularDistance(p, first, last)));
    if (maxDev < Math.max(8, chord * 0.06)) {
      return {
        kind: 'shape',
        element: { ...base, kind: 'shape', shapeType: 'line', x1: first.x, y1: first.y, x2: last.x, y2: last.y },
      };
    }
  }

  // Closed shapes need the pen to finish near where it started.
  const closed = chord < Math.max(28, diag * 0.22);
  if (!closed) return null;

  // 2. Ellipse: radial distance from the centre stays close to the ideal ellipse radius.
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const rx = Math.max(1, w / 2);
  const ry = Math.max(1, h / 2);
  let errSum = 0;
  for (const p of pts) {
    const nx = (p.x - cx) / rx;
    const ny = (p.y - cy) / ry;
    errSum += Math.abs(Math.hypot(nx, ny) - 1);
  }
  const ellipseErr = errSum / pts.length;

  // 3. Polygon: a few strong corners after simplification.
  const simplified = simplify([...pts, first], diag * 0.08);
  // Drop the duplicate closing point when it sits on top of the first vertex
  const verts = simplified.slice(0, -1);
  const cornerCount = verts.length;

  if (ellipseErr < 0.12 && (cornerCount > 4 || ellipseErr < 0.07)) {
    return {
      kind: 'shape',
      element: { ...base, kind: 'shape', shapeType: 'ellipse', x1: minX, y1: minY, x2: maxX, y2: maxY },
    };
  }

  if (cornerCount === 4) {
    // Axis-aligned rectangle when every vertex sits near a bounding-box corner
    const corners = [
      { x: minX, y: minY },
      { x: maxX, y: minY },
      { x: maxX, y: maxY },
      { x: minX, y: maxY },
    ];
    const tol = Math.max(18, Math.min(w, h) * 0.22);
    const allNearCorners = verts.every((v) => corners.some((c) => dist(v, c) < tol));
    if (allNearCorners) {
      return {
        kind: 'shape',
        element: { ...base, kind: 'shape', shapeType: 'rect', x1: minX, y1: minY, x2: maxX, y2: maxY },
      };
    }
  }

  if (cornerCount >= 3 && cornerCount <= 6) {
    return {
      kind: 'polygon',
      element: {
        ...stroke,
        points: [...verts, verts[0]],
        pressures: undefined,
      },
    };
  }

  return null;
}
