/** A lesson that is ready to teach: its board, experiment, questions and what the teacher says, part by part. */
import type { PlanPart } from '../../shared/lesson/plan';
import type { BoardElement, SyncedState } from '../../shared/types';

/** One of four, the right one first; the order is mixed when it is given. */
export interface LessonQuestion {
  /** Permanent: never used again for another question. */
  id: string;
  /** Asked before the teaching and, with other numbers, after it. */
  pair: string;
  at: string;
  ask: string;
  options: [string, string, string, string];
  how: string;
}
export interface LessonPage { title: string; draw: () => BoardElement[] }
export interface LessonPart extends Pick<PlanPart, 'kind' | 'title' | 'minutes' | 'optional' | 'lab'> {
  key: string;
  page?: LessonPage;
  /** What to say, ask and expect. For the teacher only. */
  say: string[];
  quiz?: { title: string; /** What they expect, before the teaching. */ guess?: boolean; questions: LessonQuestion[] };
  runs?: Array<{ name: string; v: SyncedState }>;
}
export interface Lesson {
  id: string;
  title: string;
  /** Exam subjects it belongs to; the first one gives the exercises. */
  subjectIds: string[];
  /** The section exercises and homework come from. */
  ref: string;
  topic: string;
  minutes: number;
  goals: string[];
  needs: string[];
  parts: LessonPart[];
}

const INK = '#0f172a';
let made = 0;
const id = (): string => `el-l${(made++).toString(36)}${Math.random().toString(36).slice(2, 8)}`;
export const words = (x: number, y: number, text: string, fontSize = 26, o: { bold?: boolean; color?: string } = {}): BoardElement =>
  ({ id: id(), kind: 'text', x, y, text, color: o.color ?? INK, fontSize, ...(o.bold ? { fontWeight: 'bold' as const } : {}), createdAt: Date.now() });
export const tex = (x: number, y: number, latex: string, fontSize = 30, color = INK): BoardElement =>
  ({ id: id(), kind: 'math', x, y, latex, color, fontSize, createdAt: Date.now() });
export const shape = (shapeType: 'line' | 'arrow' | 'rect' | 'ellipse', x1: number, y1: number, x2: number, y2: number, color = INK, fillColor?: string, width = 3): BoardElement =>
  ({ id: id(), kind: 'shape', shapeType, x1, y1, x2, y2, color, width, ...(fillColor ? { fillColor } : {}), createdAt: Date.now() });
/** The graph of a function, drawn as one line of the pen. X and Y turn its numbers into places on the board. */
export const curve = (f: (x: number) => number, from: number, to: number, X: (x: number) => number, Y: (y: number) => number, color: string): BoardElement =>
  ({ id: id(), kind: 'stroke', tool: 'pen', points: Array.from({ length: 49 }, (_, i) => { const x = from + ((to - from) * i) / 48; return { x: X(x), y: Y(f(x)) }; }), color, width: 5, opacity: 1, createdAt: Date.now() });
