/**
 * Papers given to a class. The paper is kept whole, with its answers, so that later changes to the
 * questions do not change a paper somebody has already written.
 *
 *   exam_papers(id, room_code, created_at, data_json)
 *   exam_sheets(id, paper_id, student_name, started_at, data_json)
 */
import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { cleanRemarks, type Remark } from '../../shared/exam/essay';
import { finalMark, itemMarks, itemRemarks, type ClassPaper, type ClassSheet, type Marker, type Marking, type MarkingDesk, type Markings, type MySheet, type SheetPhotos } from '../../shared/exam/marking';
import { sectionScores } from '../../shared/exam/scores';
import type { ExamAnswer, ExamAnswers, ExamPaperView, ExamResult, SectionScore } from '../../shared/exam/types';
import { PHOTO_LIMITS, type ReadLine, type SheetPhoto } from '../../shared/photos';
import { homeworkPseudonyms } from '../retention';
import { markPaper, type ExamPaperMade } from './paper';

export const CLASS_EXAM_SCHEMA = `
  CREATE TABLE IF NOT EXISTS exam_papers (
    id TEXT PRIMARY KEY,
    room_code TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    data_json TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_exam_papers_room ON exam_papers(room_code);
  CREATE TABLE IF NOT EXISTS exam_sheets (
    id TEXT PRIMARY KEY,
    paper_id TEXT NOT NULL,
    student_name TEXT NOT NULL,
    started_at INTEGER NOT NULL,
    data_json TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_exam_sheets_paper ON exam_sheets(paper_id);
`;

interface PaperRow { id: string; roomCode: string; title: string; createdAt: number; made: ExamPaperMade; timed: boolean; markers: 1 | 2; open: boolean; released: boolean; /** Group work: the app's marks are given at once. */ auto?: boolean; shareToken: string; markerTokens: { 2: string; 3: string } }
interface SheetRow { id: string; paperId: string; key: string; no: number; name: string; studentId?: string; startedAt: number; handedAt?: number; lateBy?: number; answers: ExamAnswers; /** When each answer was last changed, by this server's clock. */ times?: Record<string, number>; result?: ExamResult; markings: Markings; /** The pictures themselves are in the photo store. */ photos?: SheetPhotos }

export const MAX_PAPERS = 60;
/** Group work of a lesson is counted apart: a few groups, a few times. */
export const MAX_GROUP_WORK = 200;
export const MAX_SHEETS = 200;
/** Writing the last answer and pressing the button is not being late. */
const GRACE = 90_000;
const token = () => crypto.randomBytes(18).toString('base64url');
const round = (v: number) => Math.round(v * 100) / 100;

/** A paper's number leads to its answers through the practice page, so students do not get it. */
const forStudent = (v: ExamPaperView): ExamPaperView => ({ ...v, seed: 0, rev: '' });

export function cleanAnswers(made: ExamPaperMade, raw: unknown): ExamAnswers {
  const out: ExamAnswers = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const id of Object.keys(made.keys)) {
    const v = Object.hasOwn(raw, id) ? (raw as Record<string, unknown>)[id] : undefined;
    if (typeof v === 'string') out[id] = v.slice(0, 6000);
    else if (typeof v === 'number' && Number.isFinite(v)) out[id] = v;
    else if (Array.isArray(v)) out[id] = v.slice(0, 12).map((x) => (typeof x === 'number' && Number.isInteger(x) ? x : null)) as ExamAnswer;
  }
  return out;
}

export class ClassExams {
  constructor(private readonly db: DatabaseSync, private readonly now: () => number = Date.now) {
    db.exec(CLASS_EXAM_SCHEMA);
  }

  private readonly rows = <T,>(sql: string, ...args: Array<string | number>): T[] =>
    (this.db.prepare(sql).all(...args) as Array<{ data_json: string }>).flatMap((r) => {
      try {
        return [JSON.parse(r.data_json) as T];
      } catch {
        return [];
      }
    });

  private savePaper(p: PaperRow): void {
    this.db.prepare('INSERT INTO exam_papers (id, room_code, created_at, data_json) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json').run(p.id, p.roomCode, p.createdAt, JSON.stringify(p));
  }
  private saveSheet(s: SheetRow): void {
    this.db.prepare('INSERT INTO exam_sheets (id, paper_id, student_name, started_at, data_json) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET student_name = excluded.student_name, data_json = excluded.data_json').run(s.id, s.paperId, s.name, s.startedAt, JSON.stringify(s));
  }

  paper(id: string): PaperRow | undefined {
    return this.rows<PaperRow>('SELECT data_json FROM exam_papers WHERE id = ?', id)[0];
  }
  private sheets(paperId: string): SheetRow[] {
    return this.rows<SheetRow>('SELECT data_json FROM exam_sheets WHERE paper_id = ? ORDER BY started_at', paperId);
  }
  private sheet(paperId: string, id: string): SheetRow | undefined {
    return this.rows<SheetRow>('SELECT data_json FROM exam_sheets WHERE id = ? AND paper_id = ?', id, paperId)[0];
  }

  create(roomCode: string, made: ExamPaperMade, o: { title: string; timed: boolean; markers: 1 | 2; auto?: boolean }): ClassPaper | null {
    const have = this.rows<PaperRow>('SELECT data_json FROM exam_papers WHERE room_code = ?', roomCode).filter((p) => Boolean(p.auto) === Boolean(o.auto)).length;
    if (have >= (o.auto ? MAX_GROUP_WORK : MAX_PAPERS)) return null;
    const p: PaperRow = { id: crypto.randomUUID(), roomCode, title: o.title, createdAt: this.now(), made, timed: o.timed, markers: o.markers, open: true, released: o.auto === true, ...(o.auto ? { auto: true } : {}), shareToken: token(), markerTokens: { 2: token(), 3: token() } };
    this.savePaper(p);
    return this.view(p);
  }

  list(roomCode: string): ClassPaper[] {
    return this.rows<PaperRow>('SELECT data_json FROM exam_papers WHERE room_code = ? ORDER BY created_at DESC', roomCode).map((p) => this.view(p));
  }

  view(p: PaperRow): ClassPaper {
    const { made, roomCode: _room, ...rest } = p;
    const sheets = this.sheets(p.id).map((s): ClassSheet => ({
      id: s.id, no: s.no, name: s.name, startedAt: s.startedAt, markings: s.markings, final: finalMark(s.markings, made.view.marks, p.markers),
      ...(s.handedAt ? { handedAt: s.handedAt } : {}), ...(s.lateBy ? { lateBy: s.lateBy } : {}),
    }));
    return { ...rest, view: made.view, sheets };
  }

  update(id: string, change: { open?: unknown; released?: unknown; markers?: unknown; newLinks?: unknown }): ClassPaper | null {
    const p = this.paper(id);
    if (!p) return null;
    if (typeof change.open === 'boolean') p.open = change.open;
    if (typeof change.released === 'boolean') p.released = change.released;
    if (change.markers === 1 || change.markers === 2) p.markers = change.markers;
    if (change.newLinks === true) p.markerTokens = { 2: token(), 3: token() };
    this.savePaper(p);
    return this.view(p);
  }

  remove(id: string): void {
    this.db.prepare('DELETE FROM exam_sheets WHERE paper_id = ?').run(id);
    this.db.prepare('DELETE FROM exam_papers WHERE id = ?').run(id);
  }
  removeRooms(codes: string[]): void {
    for (const code of codes) for (const p of this.rows<PaperRow>('SELECT data_json FROM exam_papers WHERE room_code = ?', code)) this.remove(p.id);
  }

  /* ---------- Students ---------- */

  private readonly endOf = (p: PaperRow, s: SheetRow) => (p.timed ? s.startedAt + p.made.view.minutes * 60_000 : null);

  mine(p: PaperRow, s: SheetRow): MySheet {
    const final = finalMark(s.markings, p.made.view.marks, p.markers);
    return {
      title: p.title, no: s.no, view: forStudent(p.made.view), startedAt: s.startedAt, endsAt: this.endOf(p, s), answers: s.answers,
      ...(s.photos ? { photos: Object.fromEntries(Object.entries(s.photos).map(([id, all]) => [id, all.map(({ lines: _lines, ...x }) => x)])) } : {}),
      ...(s.handedAt && this.photosOpen(p, s) ? { photosUntil: s.handedAt + PHOTO_LIMITS.minutesAfter * 60_000 } : {}),
      ...(s.handedAt ? { handedAt: s.handedAt } : {}), ...(s.lateBy ? { lateBy: s.lateBy } : {}),
      ...(p.released && s.result && final.state === 'done' ? { marked: { result: s.result, marks: itemMarks(s.markings, final.used), mark: final.mark!, remarks: itemRemarks(s.markings, final.used) } } : {}),
    };
  }

  byKey(p: PaperRow, sheetId: string, sheetKey: string, same: (a: string, b: string) => boolean): SheetRow | undefined {
    const s = this.sheet(p.id, sheetId);
    return s && same(s.key, sheetKey) ? s : undefined;
  }

  /** A student who comes back, also on another device, goes on with the sheet they had. */
  start(p: PaperRow, name: string, studentId?: string): { sheet: SheetRow } | { error: 'closed' | 'full' } {
    const all = this.sheets(p.id);
    const had = studentId && all.find((s) => s.studentId === studentId);
    if (had) return { sheet: had };
    if (!p.open) return { error: 'closed' };
    if (all.length >= MAX_SHEETS) return { error: 'full' };
    const taken = new Set(all.map((s) => s.no));
    let no = 0;
    do no = crypto.randomInt(100, 1000); while (taken.has(no));
    const sheet: SheetRow = { id: crypto.randomUUID(), paperId: p.id, key: token(), no, name, startedAt: this.now(), answers: {}, markings: {}, ...(studentId ? { studentId } : {}) };
    this.saveSheet(sheet);
    return { sheet };
  }

  /**
   * The answers with what a device sends. `edits` are only the answers changed there: for each question
   * the one written last stays, so a device that was offline cannot undo what was written since on another.
   * Without them `raw` is the whole sheet, as pages opened before this was added still send it.
   */
  private merged(p: PaperRow, s: SheetRow, raw: unknown, edits: unknown): Pick<SheetRow, 'answers' | 'times'> {
    if (!edits || typeof edits !== 'object') return { answers: cleanAnswers(p.made, raw), ...(s.times ? { times: s.times } : {}) };
    const now = this.now();
    const of = (id: string) => (edits as Record<string, { v?: unknown; ago?: unknown } | null>)[id];
    const said = cleanAnswers(p.made, Object.fromEntries(Object.keys(p.made.keys).flatMap((id) => (Object.hasOwn(edits, id) ? [[id, of(id)?.v]] : []))));
    const answers = { ...s.answers }, times = { ...s.times };
    for (const [id, v] of Object.entries(said)) {
      const ago = of(id)?.ago;
      const at = now - (typeof ago === 'number' && ago > 0 ? ago : 0);
      if (at < (times[id] ?? 0)) continue;
      answers[id] = v;
      times[id] = at;
    }
    return { answers, times };
  }

  /** The sheet as it is stored now. */
  again(s: SheetRow): SheetRow {
    return this.sheet(s.paperId, s.id) ?? s;
  }

  /** Answers kept while writing; false when they are not: the sheet is in, or the time has passed. */
  keep(p: PaperRow, s: SheetRow, raw: unknown, edits?: unknown): boolean {
    if (s.handedAt) return false;
    const end = this.endOf(p, s);
    // What is written after the time does not replace what was there: it comes with handing in, marked late.
    if (end && this.now() > end + GRACE) return false;
    this.saveSheet({ ...s, ...this.merged(p, s, raw, edits) });
    return true;
  }

  handIn(p: PaperRow, s: SheetRow, raw: unknown, edits?: unknown): SheetRow {
    if (s.handedAt) return s;
    const { answers, times } = this.merged(p, s, raw, edits);
    const result = markPaper(p.made, answers);
    const at = this.now();
    const end = this.endOf(p, s);
    const lateBy = end && at > end + GRACE ? Math.ceil((at - end) / 60_000) : 0;
    const next: SheetRow = { ...s, answers, ...(times ? { times } : {}), result, handedAt: at, ...(lateBy ? { lateBy } : {}) };
    // Nothing waits for a person, unless an answer could not be read.
    if (p.auto && result.marks.every((m) => m.state !== 'hand')) next.markings = { 1: { by: Object.fromEntries(result.marks.map((m) => [m.id, m.got])), done: true, at } };
    this.saveSheet(next);
    return next;
  }

  /** A sheet somebody started and never handed in: taken as it stands. */
  collect(p: PaperRow, sheetId: string): boolean {
    const s = this.sheet(p.id, sheetId);
    if (!s || s.handedAt) return false;
    this.handIn(p, s, s.answers);
    return true;
  }
  dropSheet(p: PaperRow, sheetId: string): boolean {
    return Number(this.db.prepare('DELETE FROM exam_sheets WHERE id = ? AND paper_id = ?').run(sheetId, p.id).changes) > 0;
  }

  /* ---------- Markers ---------- */

  /** What the app marked is filled in for every marker. What waits for a person stays empty. */
  private marking(s: SheetRow, marker: Marker): Marking {
    return s.markings[marker] ?? { by: Object.fromEntries(s.result!.marks.filter((m) => m.state !== 'hand').map((m) => [m.id, m.got])), done: false };
  }

  desk(p: PaperRow, marker: Marker): MarkingDesk {
    const sheets = this.sheets(p.id)
      .filter((s) => s.handedAt && (marker !== 3 || s.markings[3] || finalMark(s.markings, p.made.view.marks, p.markers).state === 'third'))
      // By number: the order in which they started would say something about who they are.
      .sort((a, b) => a.no - b.no)
      .map((s) => ({ id: s.id, no: s.no, ...(marker === 1 ? { name: s.name } : {}), answers: s.answers, result: s.result!, mine: this.marking(s, marker), ...(s.photos ? { photos: s.photos } : {}) }));
    return { title: p.title, view: p.made.view, marker, released: p.released, sheets };
  }

  /* ---------- Photographs of what was written on paper ---------- */

  private photosOpen(p: PaperRow, s: SheetRow): boolean {
    if (p.released || Object.values(s.markings).some((m) => m?.done)) return false;
    return !s.handedAt || this.now() <= s.handedAt + PHOTO_LIMITS.minutesAfter * 60_000;
  }
  /** Why a photograph cannot be added, or null. */
  photoRefused(p: PaperRow, s: SheetRow, item: string): 'none' | 'closed' | 'full' | null {
    if (!p.made.view.questions.some((q) => q.items.some((i) => i.id === item && i.kind === 'written'))) return 'none';
    if (!this.photosOpen(p, s)) return 'closed';
    const all = Object.values(s.photos ?? {}).reduce((n, x) => n + x.length, 0);
    return (s.photos?.[item]?.length ?? 0) >= PHOTO_LIMITS.item || all >= PHOTO_LIMITS.sheet ? 'full' : null;
  }
  /** The picture is stored already. False when the sheet changed meanwhile and it is not taken. */
  addPhoto(p: PaperRow, sheetId: string, item: string, id: string): boolean {
    const s = this.sheet(p.id, sheetId);
    if (!s || this.photoRefused(p, s, item)) return false;
    const at = this.now();
    const photo: SheetPhoto = { id, at, ...(s.handedAt ? { after: Math.max(1, Math.ceil((at - s.handedAt) / 60_000)) } : {}) };
    this.saveSheet({ ...s, photos: { ...s.photos, [item]: [...(s.photos?.[item] ?? []), photo] } });
    return true;
  }
  hasPhoto(s: SheetRow, id: string): boolean {
    return Object.values(s.photos ?? {}).some((all) => all.some((x) => x.id === id));
  }
  mayDropPhoto(p: PaperRow, s: SheetRow, id: string): boolean {
    return this.photosOpen(p, s) && this.hasPhoto(s, id);
  }
  dropPhoto(p: PaperRow, sheetId: string, id: string): void {
    const s = this.sheet(p.id, sheetId);
    if (s?.photos) this.saveSheet({ ...s, photos: Object.fromEntries(Object.entries(s.photos).map(([k, all]) => [k, all.filter((x) => x.id !== id)] as const).filter(([, all]) => all.length)) });
  }
  /** What the app read in it, kept so that nobody asks twice. */
  photoRead(p: PaperRow, sheetId: string, id: string, lines: ReadLine[]): void {
    const s = this.sheet(p.id, sheetId);
    if (s?.photos) this.saveSheet({ ...s, photos: Object.fromEntries(Object.entries(s.photos).map(([k, all]) => [k, all.map((x) => (x.id === id ? { ...x, lines } : x))])) });
  }
  /** A photograph a marker may see. */
  photoFor(p: PaperRow, marker: Marker, sheetId: string, id: string): SheetPhoto | null {
    const s = this.sheet(p.id, sheetId);
    if (!s?.handedAt || (marker === 3 && !s.markings[3] && finalMark(s.markings, p.made.view.marks, p.markers).state !== 'third')) return null;
    return Object.values(s.photos ?? {}).flat().find((x) => x.id === id) ?? null;
  }
  photosOf(p: PaperRow, sheetId: string): string[] {
    return Object.values(this.sheet(p.id, sheetId)?.photos ?? {}).flat().map((x) => x.id);
  }
  paperIds(codes: string[]): string[] {
    return codes.flatMap((code) => this.rows<PaperRow>('SELECT data_json FROM exam_papers WHERE room_code = ?', code).map((p) => p.id));
  }
  /** Handwriting is personal too: it goes when the names go. Returns what has to leave the photo store. */
  forgetPhotos(roomCode: string, before: number): string[] {
    return this.paperIds([roomCode]).flatMap((id) => this.sheets(id)).filter((s) => s.photos && (s.handedAt ?? s.startedAt) < before).flatMap((s) => {
      const { photos, ...rest } = s;
      this.saveSheet(rest);
      return Object.values(photos!).flat().map((x) => x.id);
    });
  }

  /** What a student typed for one question, with the question. */
  typed(p: PaperRow, marker: Marker, sheetId: string, item: string): { made: ExamPaperMade; answer: string } | null {
    const s = this.sheet(p.id, sheetId);
    if (!s?.handedAt || (marker === 3 && !s.markings[3] && finalMark(s.markings, p.made.view.marks, p.markers).state !== 'third')) return null;
    const answer = Object.hasOwn(s.answers, item) ? s.answers[item] : null;
    return typeof answer === 'string' ? { made: p.made, answer } : null;
  }

  /** Null when something is wrong with what was sent. */
  mark(p: PaperRow, marker: Marker, sheetId: string, raw: { by?: unknown; done?: unknown; remarks?: unknown }): Marking | null {
    const s = this.sheet(p.id, sheetId);
    if (!s?.handedAt || !raw.by || typeof raw.by !== 'object') return null;
    if (marker === 3 && !s.markings[3] && finalMark(s.markings, p.made.view.marks, p.markers).state !== 'third') return null;
    const by: Record<string, number> = {};
    for (const m of s.result!.marks) {
      const v = Object.hasOwn(raw.by, m.id) ? (raw.by as Record<string, unknown>)[m.id] : undefined;
      if (v === undefined || v === null) continue;
      if (typeof v !== 'number' || !(v >= 0 && v <= m.max)) return null;
      by[m.id] = round(v);
    }
    // Finished means a mark for everything.
    const done = raw.done === true && s.result!.marks.every((m) => m.id in by);
    if (raw.done === true && !done) return null;
    // Remarks that were not sent stay as they were.
    let remarks = s.markings[marker]?.remarks;
    if (raw.remarks && typeof raw.remarks === 'object') {
      remarks = {};
      for (const m of s.result!.marks) {
        const said = s.answers[m.id];
        const list: Remark[] = typeof said === 'string' && Object.hasOwn(raw.remarks, m.id) ? cleanRemarks((raw.remarks as Record<string, unknown>)[m.id], said) : [];
        if (list.length) remarks[m.id] = list;
      }
    }
    const next: Marking = { by, done, at: this.now(), ...(remarks && Object.keys(remarks).length ? { remarks } : {}) };
    this.saveSheet({ ...s, markings: { ...s.markings, [marker]: next } });
    return next;
  }

  /** Marks per section of every sheet handed in; what still waits for a person is left out. */
  sectionsOf(roomCode: string): Array<{ subjectId: string; name: string; studentId?: string; at: number; sections: SectionScore[] }> {
    return this.rows<PaperRow>('SELECT data_json FROM exam_papers WHERE room_code = ?', roomCode).flatMap((p) => this.sheets(p.id).filter((s) => s.handedAt && s.result).map((s) => {
      const final = finalMark(s.markings, p.made.view.marks, p.markers);
      return { subjectId: p.made.view.subjectId, name: s.name, ...(s.studentId ? { studentId: s.studentId } : {}), at: s.handedAt!, sections: sectionScores(p.made.view.questions, s.result!.marks, final.state === 'done' ? itemMarks(s.markings, final.used) : {}) };
    }));
  }

  /* ---------- Privacy ---------- */

  /** As with homework: names and ids go, numbers and marks stay. */
  pseudonymize(roomCode: string, before: number, language: string | undefined, known: Map<string, string>, ids: Map<string, string>): number {
    const all = this.rows<PaperRow>('SELECT data_json FROM exam_papers WHERE room_code = ?', roomCode).flatMap((p) => this.sheets(p.id));
    const nameFor = homeworkPseudonyms(known, all.map((s) => s.name), language);
    let n = 0;
    for (const s of all) {
      if ((s.handedAt ?? s.startedAt) >= before && !known.has(s.name)) continue;
      const { studentId, ...rest } = s;
      const name = nameFor(s.name, studentId, studentId ? ids.get(studentId) : undefined);
      if (name === s.name && !studentId) continue;
      this.saveSheet({ ...rest, name });
      n += 1;
    }
    return n;
  }

  export(codes: string[]): unknown[] {
    return codes.flatMap((code) => this.list(code)).map(({ shareToken: _s, markerTokens: _m, sheets, ...p }) => ({
      ...p,
      sheets: sheets.map((x) => { const s = this.sheet(p.id, x.id); return { ...x, answers: s?.answers, ...(s?.photos ? { photos: s.photos } : {}) }; }),
    }));
  }
}
