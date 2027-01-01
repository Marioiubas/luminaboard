import type { ExactSpec } from './exact';
import type { OrganisedSpec } from './organise';
import type { SceneSpec } from './scene';

/**
 * Diagrams Lumina draws on the board. The AI writes a small description (`DiagramSpec`), the
 * layout code turns it into drawing primitives (`DiagramPrim`) in the diagram's own coordinates,
 * and the board draws them hand-drawn (rough) or clean. Labels may contain $…$ LaTeX.
 */

export type DiagramStyle = 'sketch' | 'clean';

/** Named directions; numbers are degrees counter-clockwise from "right". */
export type ForceDirection =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'normal'
  | 'into_surface'
  | 'along_up'
  | 'along_down'
  | number;

export interface ForceSpec {
  label: string;
  dir: ForceDirection;
  /** Relative length, 1 = normal (0.3–2). */
  size?: number;
  /** Where the arrow starts: the body's centre (default) or the contact surface. */
  from?: 'center' | 'surface';
  color?: string;
}

export interface ForcesSpec {
  type: 'forces';
  title?: string;
  body?: 'box' | 'ball' | 'point';
  surface?: 'none' | 'floor' | 'incline' | 'ceiling' | 'wall';
  /** Incline angle in degrees. */
  angle?: number;
  /** Optional label for the incline angle, e.g. "$\\varphi$". */
  angleLabel?: string;
  forces: ForceSpec[];
  /** Dashed x/y axes through the body (along the incline when there is one). */
  axes?: boolean;
  /** A velocity arrow above the body. */
  motion?: 'left' | 'right' | 'up' | 'down' | 'along_up' | 'along_down' | 'none';
  motionLabel?: string;
  /** A rope from the body up to the ceiling (the tension force is still listed in forces). */
  hanging?: boolean;
}

export interface GraphCurve {
  /** In terms of x, e.g. "2*x+1", "x^2", "10 - 2x", "sin(x)". */
  expr?: string;
  points?: Array<[number, number]>;
  label?: string;
  dashed?: boolean;
  color?: string;
  /** Draw it only for x from `from` to `to` (a branch, or a function on a closed interval). */
  from?: number;
  to?: number;
  /** Draw the derivative of `expr` instead of `expr` itself. */
  deriv?: boolean;
  /** `expr` is in x and y and the curve is where it is 0: "x^2+y^2-9" is a circle. */
  implicit?: boolean;
  /** A tangent line, drawn for another curve. */
  tangent?: boolean;
}

/** A number on a diagram the teacher can change live (a slider), e.g. a in "a*x^2", or υ0. */
export interface DiagramParam {
  /** One letter used in the curve expressions (a, b, k, ω…), or a projectile field (angle, v0, height, g). */
  name: string;
  label?: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  /** How far a number that is said may go, past the ends of the slider. */
  least?: number;
  most?: number;
}

export interface GraphSpec {
  type: 'graph';
  /** Letters the curves use besides x, with their current values and slider ranges. */
  params?: DiagramParam[];
  title?: string;
  x: { label: string; min: number; max: number };
  y: { label: string; min: number; max: number };
  curves: GraphCurve[];
  points?: Array<{ x: number; y: number; label?: string; guides?: boolean }>;
  /** Vertical (x = …) or horizontal (y = …) lines, e.g. asymptotes. */
  lines?: Array<{ x?: number; y?: number; label?: string; dashed?: boolean }>;
  /** Shade the area under curve `curve` between `from` and `to` (e.g. displacement on a υ–t graph). */
  shade?: { curve: number; from: number; to: number; label?: string; /** Up to this curve instead of the axis. */ and?: number };
  /** Number labels on the axes (default true). */
  ticks?: boolean;
  /** Faint squares behind the curves. */
  grid?: boolean;
  /** Empty axes, asked for as such: functions are added to them later. */
  blank?: boolean;
  /** The teacher chose the ranges of the axes: a new curve does not change them. */
  fixed?: boolean;
}

export interface ProjectileSpec {
  type: 'projectile';
  title?: string;
  launch: 'horizontal' | 'angled';
  /** Launch angle in degrees (angled only). */
  angle?: number;
  /** With a launch speed (m/s) the drawing is to scale and the range and heights are worked out. */
  v0?: number;
  /** Launch height in metres (horizontal launch). */
  height?: number;
  /** Gravity in m/s² (9.81 unless changed, e.g. 1.62 on the Moon). */
  g?: number;
  showVelocity?: boolean;
  showComponents?: boolean;
  labels?: { v0?: string; h?: string; R?: string; hmax?: string; x?: string; y?: string };
}

export type CircuitPartKind =
  | 'battery'
  | 'resistor'
  | 'lamp'
  | 'switch'
  | 'switch_closed'
  | 'ammeter'
  | 'voltmeter'
  | 'capacitor'
  | 'coil'
  | 'diode';

export interface CircuitPart {
  kind: CircuitPartKind;
  label?: string;
}

export interface CircuitSpec {
  type: 'circuit';
  title?: string;
  /** The source (battery) on the left side. */
  source?: CircuitPart;
  /** Parts in series around the loop. */
  parts?: CircuitPart[];
  /** Parallel branches between the top and bottom wires; each branch lists its parts in series. */
  branches?: CircuitPart[][];
}

export interface GeometrySpec {
  type: 'geometry';
  title?: string;
  /** Coordinates in any units, y up (as in math). */
  points: Array<{ name: string; x: number; y: number; hidden?: boolean }>;
  segments?: Array<{ from: string; to: string; label?: string; dashed?: boolean; marks?: number }>;
  polygons?: Array<{ points: string[]; fill?: boolean }>;
  circles?: Array<{ center: string; radius?: number; through?: string; label?: string }>;
  angles?: Array<{ at: string; from: string; to: string; label?: string; right?: boolean }>;
}

export interface FlowNode {
  id: string;
  text: string;
  shape?: 'start' | 'end' | 'process' | 'decision' | 'io';
}

export interface FlowchartSpec {
  type: 'flowchart';
  title?: string;
  nodes: FlowNode[];
  edges: Array<{ from: string; to: string; label?: string }>;
}

export type DiagramSpec = ForcesSpec | GraphSpec | ProjectileSpec | CircuitSpec | GeometrySpec | FlowchartSpec | SceneSpec | OrganisedSpec | ExactSpec;
export type DiagramType = DiagramSpec['type'];
export const DIAGRAM_TYPES: DiagramType[] = ['forces', 'graph', 'projectile', 'circuit', 'geometry', 'flowchart', 'scene', 'table', 'chart', 'numberline', 'timeline', 'mindmap', 'venn', 'atom', 'vectors', 'unitcircle', 'molecule', 'conic', 'lens', 'tree', 'triangle', 'mirror', 'circular', 'pulley', 'refraction', 'field', 'figure', 'model', 'stats', 'nodes', 'programchart'];

/** Drawing primitives, in the diagram's own coordinates (y down). `c` = colour (default: the ink), `o` = how solid a fill is (0.55 unless given). */
export type DiagramPrim =
  | { t: 'line'; x1: number; y1: number; x2: number; y2: number; arrow?: 'end' | 'start' | 'both'; dash?: boolean; w?: number; c?: string }
  | { t: 'poly'; pts: Array<[number, number]>; closed?: boolean; fill?: string; dash?: boolean; w?: number; c?: string; arrow?: 'end'; o?: number }
  | { t: 'rect'; x: number; y: number; w: number; h: number; r?: number; fill?: string; c?: string; sw?: number; o?: number }
  | { t: 'ellipse'; cx: number; cy: number; rx: number; ry: number; fill?: string; c?: string; sw?: number; o?: number }
  | { t: 'arc'; cx: number; cy: number; r: number; a0: number; a1: number; c?: string; w?: number }
  | { t: 'dot'; x: number; y: number; r: number; c?: string }
  | {
      t: 'label';
      x: number;
      y: number;
      text: string;
      size: number;
      align?: 'left' | 'center' | 'right';
      base?: 'top' | 'middle' | 'bottom';
      c?: string;
      bold?: boolean;
    };

export interface DiagramLayout {
  prims: DiagramPrim[];
  width: number;
  height: number;
}
