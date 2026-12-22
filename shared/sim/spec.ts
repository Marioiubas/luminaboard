/**
 * A simulation as data: quantities, equations and what to draw. Built-in experiments and the ones
 * Lumina makes are written the same way, and the same code checks and runs both (see model.ts).
 *
 * Formulas are in base units (m, kg, s, rad): a slider in km/h or degrees is converted first, and
 * results are converted back to the unit they are shown in.
 */
export type Text = string | { el: string; en: string };

export interface SimQuantity { id: string; name: Text; unit?: string }
export interface SimParam extends SimQuantity { value: number; min: number; max: number; step?: number }
export interface SimConst extends SimQuantity { value: number }
/** Changes with time: where it starts and how fast it changes. */
export interface SimState extends SimQuantity { start: string; rate: string }
export interface SimOutput extends SimQuantity { expr: string; digits?: number; /** Used by other formulas or drawings only. */ quiet?: boolean }

export type SimTone = 'indigo' | 'rose' | 'green' | 'amber' | 'sky' | 'violet' | 'ink' | 'soft';

export interface SimCurve { name?: Text; expr: string; tone?: SimTone; dash?: boolean }
export interface SimPoint { name?: Text; x: string; y: string; tone?: SimTone; drop?: boolean }
export interface SimAxis { name: Text; unit?: string; from: string; to: string }

/** y against time, over the whole run. */
export interface TimeView { kind: 'time'; title?: Text; y: { name: Text; unit?: string }; curves: SimCurve[] }
/** y against a quantity that is swept, e.g. demand against price. `upright` draws the swept one on the vertical axis. */
export interface SweepView { kind: 'sweep'; title?: Text; over: SimQuantity & { from: string; to: string }; y: SimAxis; curves: SimCurve[]; points?: SimPoint[]; areas?: Array<{ name?: Text; from: string; to: string; top: string; bottom: string; tone?: SimTone }>; upright?: boolean }
/** A drawing in real lengths. */
export interface SceneView {
  kind: 'scene';
  title?: Text;
  x: [string, string];
  y: [string, string];
  items: Array<
    | { kind: 'dot'; x: string; y: string; r?: number; tone?: SimTone; name?: Text; trail?: boolean }
    | { kind: 'box'; x: string; y: string; w: string; h: string; tone?: SimTone; name?: Text }
    | { kind: 'line' | 'spring'; x1: string; y1: string; x2: string; y2: string; tone?: SimTone; dash?: boolean }
    | { kind: 'arrow'; x: string; y: string; dx: string; dy: string; tone?: SimTone; name?: Text }
  >;
}
export type SimView = TimeView | SweepView | SceneView;

export interface SimSpec {
  title: Text;
  about?: Text;
  params: SimParam[];
  consts?: SimConst[];
  /** Given when something moves. `max` in `unit` (seconds unless said). */
  time?: { max: number; unit?: string };
  state?: SimState[];
  outputs: SimOutput[];
  views: SimView[];
  /** What must hold for the model to be right: a quantity that stays the same, or two that are equal. */
  checks?: Array<{ name: Text; expr: string; equals?: string }>;
  /** What the model leaves out. */
  limits?: Text;
}

export const MAX = { params: 10, consts: 10, state: 6, outputs: 16, views: 3, curves: 5, items: 14, checks: 4, json: 7500 };

export const say = (t: Text | undefined, lang: 'el' | 'en'): string => (t === undefined ? '' : typeof t === 'string' ? t : t[lang]);
