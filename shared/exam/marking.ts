/** A class paper marked by one or two people, and a third when they are far apart. */
import { nationalMark } from '../curriculum/index';
import type { SheetPhoto } from '../photos';
import type { Remark } from './essay';
import type { ExamAnswers, ExamPaperView, ExamResult } from './types';

/** Marks one person gave, item by item. */
export interface Marking {
  by: Record<string, number>;
  done: boolean;
  at?: number;
  /** What they wrote about typed answers, each remark on words of the answer. */
  remarks?: Record<string, Remark[]>;
}
export type Marker = 1 | 2 | 3;
export type Markings = Partial<Record<Marker, Marking>>;

export interface FinalMark {
  /** open: somebody has not finished. third: the two are too far apart. */
  state: 'open' | 'third' | 'done';
  /** Out of 20. */
  mark?: number;
  /** The markers whose marks count, for the marks of each item. */
  used: Marker[];
}

const total = (m: Marking) => Object.values(m.by).reduce((a, v) => a + v, 0);
const round = (v: number) => Math.round(v * 100) / 100;

/**
 * The rule of the national exams on a paper out of `max`: the mean of two, and when they are more
 * than 12 of 100 apart a third marks it and the two highest count. With one marker, their mark.
 */
export function finalMark(markings: Markings, max: number, markers: 1 | 2): FinalMark {
  const [a, b, c] = [markings[1], markings[2], markings[3]];
  if (!a?.done || (markers === 2 && !b?.done)) return { state: 'open', used: [] };
  const of = (m: Marking) => (100 * total(m)) / max;
  if (markers === 1) return { state: 'done', mark: round(of(a) / 5), used: [1] };
  const [x, y] = [of(a), of(b!)];
  const two = nationalMark(x, y);
  if (two !== null) return { state: 'done', mark: round(two), used: [1, 2] };
  if (!c?.done) return { state: 'third', used: [] };
  const z = of(c);
  const top = ([[1, x], [2, y], [3, z]] as Array<[Marker, number]>).sort((p, q) => q[1] - p[1]).slice(0, 2);
  return { state: 'done', mark: round(nationalMark(x, y, z)!), used: top.map((t) => t[0]).sort() };
}

/** The marks of each item that go with the final mark. */
export function itemMarks(markings: Markings, used: Marker[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of new Set(used.flatMap((m) => Object.keys(markings[m]?.by ?? {})))) out[id] = round(used.reduce((a, m) => a + (markings[m]!.by[id] ?? 0), 0) / used.length);
  return out;
}

/** The remarks of the markers whose marks count, the first marker's first. */
export function itemRemarks(markings: Markings, used: Marker[]): Record<string, Remark[]> {
  const out: Record<string, Remark[]> = {};
  for (const m of used) for (const [id, rs] of Object.entries(markings[m]?.remarks ?? {})) out[id] = [...(out[id] ?? []), ...rs];
  return out;
}

/** A paper given to a class, as its teacher sees it. */
export interface ClassPaper {
  id: string;
  title: string;
  createdAt: number;
  view: ExamPaperView;
  timed: boolean;
  markers: 1 | 2;
  open: boolean;
  released: boolean;
  /** Work of a group in the lesson: marked by the app at once. */
  auto?: boolean;
  shareToken: string;
  markerTokens: { 2: string; 3: string };
  sheets: ClassSheet[];
}
export interface ClassSheet {
  id: string;
  /** On the paper in place of the name, so that the second marker does not know whose it is. */
  no: number;
  name: string;
  startedAt: number;
  handedAt?: number;
  lateBy?: number;
  final: FinalMark;
  markings: Markings;
}
export type SheetPhotos = Record<string, SheetPhoto[]>;
/** What any marker gets for one sheet. The second and third never get a name or anyone else's marks. */
export interface SheetToMark { id: string; no: number; name?: string; answers: ExamAnswers; result: ExamResult; mine: Marking; /** Photographs of what was written on paper, by question. */ photos?: SheetPhotos }
export interface MarkingDesk { title: string; view: ExamPaperView; marker: Marker; released: boolean; sheets: SheetToMark[] }
/** A student's own sheet. */
export interface MySheet {
  title: string;
  no: number;
  view: ExamPaperView;
  startedAt: number;
  endsAt: number | null;
  answers: ExamAnswers;
  photos?: SheetPhotos;
  /** Photographs of what was written on paper are taken until then; only after handing in. */
  photosUntil?: number;
  handedAt?: number;
  lateBy?: number;
  /** Only once the teacher gives the marks. */
  marked?: { result: ExamResult; marks: Record<string, number>; mark: number; remarks?: Record<string, Remark[]> };
}
