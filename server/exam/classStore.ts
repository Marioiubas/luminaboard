/**
 * Papers given to a class. The paper is kept whole, with its answers, so that later changes to the
 * questions do not change a paper somebody has already written.
 * Where they are kept, and how two changes at the same moment are both kept: classTables.ts.
 */
import crypto from 'node:crypto';
import { cleanRemarks, type Remark } from '../../shared/exam/essay';
import type { CheckPart } from '../../shared/learning/check';
import { foldName } from '../../shared/studentCode';
import { finalMark, itemMarks, itemRemarks, type ClassPaper, type ClassSheet, type Marker, type Marking, type MarkingDesk, type Markings, type MySheet, type SheetPhotos } from '../../shared/exam/marking';
import { sectionScores } from '../../shared/exam/scores';
import type { ExamAnswer, ExamAnswers, ExamPaperView, ExamResult, SectionScore } from '../../shared/exam/types';
import { PHOTO_LIMITS, type ReadLine, type SheetPhoto } from '../../shared/photos';
import { homeworkPseudonyms } from '../retention';
import type { ExamTables } from './classTables';
import { markPaper, type ExamPaperMade } from './paper';

export interface PaperRow { /** One paper of a before and after. */ check?: CheckPart & { /** For the second round: the papers of the first. */ before?: string[] }; id: string; roomCode: string; title: string; createdAt: number; made: ExamPaperMade; timed: boolean; markers: 1 | 2; open: boolean; released: boolean; /** Group work: the app's marks are given at once. */ auto?: boolean; shareToken: string; markerTokens: { 2: string; 3: string } }
export interface SheetRow { /** The sheet the same student wrote before the teaching. */ before?: string; id: string; paperId: string; key: string; no: number; name: string; studentId?: string; startedAt: number; handedAt?: number; lateBy?: number; answers: ExamAnswers; /** When each answer was last changed, by this server's clock. */ times?: Record<string, number>; result?: ExamResult; markings: Markings; /** The pictures themselves are in the photo store. */ photos?: SheetPhotos }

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
  /** `tables` is asked for late: whether there is a cloud database is known once the server has started. */
  constructor(private readonly tables: () => ExamTables, private readonly now: () => number = Date.now) {}

  paper(id: string): Promise<PaperRow | undefined> {
    return this.tables().paper(id);
  }
  private sheet(paperId: string, id: string): Promise<SheetRow | undefined> {
    return this.tables().sheet(paperId, id);
  }

  async create(roomCode: string, made: ExamPaperMade, o: { title: string; timed: boolean; markers: 1 | 2; auto?: boolean }): Promise<ClassPaper | null> {
    const p: PaperRow = { id: crypto.randomUUID(), roomCode, title: o.title, createdAt: this.now(), made, timed: o.timed, markers: o.markers, open: true, released: o.auto === true, ...(o.auto ? { auto: true } : {}), shareToken: token(), markerTokens: { 2: token(), 3: token() } };
    return (await this.tables().addPaper(p, o.auto ? MAX_GROUP_WORK : MAX_PAPERS)) ? this.shown(p, []) : null;
  }

  async list(roomCode: string): Promise<ClassPaper[]> {
    // Those of a before and after are shown together, not one by one.
    const papers = (await this.tables().papers([roomCode])).filter((p) => !p.check);
    const sheets = await this.tables().sheets(papers.map((p) => p.id));
    return papers.map((p) => this.shown(p, sheets.filter((s) => s.paperId === p.id)));
  }
  async view(p: PaperRow): Promise<ClassPaper> {
    return this.shown(p, await this.tables().sheets([p.id]));
  }

  private shown(p: PaperRow, all: SheetRow[]): ClassPaper {
    const { made, roomCode: _room, ...rest } = p;
    const sheets = all.map((s): ClassSheet => ({
      id: s.id, no: s.no, name: s.name, startedAt: s.startedAt, markings: s.markings, final: finalMark(s.markings, made.view.marks, p.markers),
      ...(s.handedAt ? { handedAt: s.handedAt } : {}), ...(s.lateBy ? { lateBy: s.lateBy } : {}),
    }));
    return { ...rest, view: made.view, sheets };
  }

  async update(id: string, change: { open?: unknown; released?: unknown; markers?: unknown; newLinks?: unknown }): Promise<ClassPaper | null> {
    const p = await this.tables().changePaper(id, (was) => ({
      ...was,
      ...(typeof change.open === 'boolean' ? { open: change.open } : {}),
      ...(typeof change.released === 'boolean' ? { released: change.released } : {}),
      ...(change.markers === 1 || change.markers === 2 ? { markers: change.markers } : {}),
      ...(change.newLinks === true ? { markerTokens: { 2: token(), 3: token() } } : {}),
    }));
    return p ? this.view(p) : null;
  }

  remove(id: string): Promise<void> {
    return this.tables().dropPapers([id]);
  }
  async removeRooms(codes: string[]): Promise<void> {
    await this.tables().dropPapers(await this.paperIds(codes));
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

  async byKey(p: PaperRow, sheetId: string, sheetKey: string, same: (a: string, b: string) => boolean): Promise<SheetRow | undefined> {
    const s = await this.sheet(p.id, sheetId);
    return s && same(s.key, sheetKey) ? s : undefined;
  }

  /** A student who comes back, also on another device, goes on with the sheet they had. */
  async start(p: PaperRow, name: string, studentId?: string): Promise<{ sheet: SheetRow; paper: PaperRow } | { error: 'closed' | 'full' }> {
    if (!p.check) return this.seat(p, name, studentId);
    // One at a time: thirty who press Start together must still be shared out evenly.
    const key = `${p.check.id}:${p.check.round}`;
    const mine = (this.sharing.get(key) ?? Promise.resolve()).catch(() => {}).then(async () => {
      const { paper, before } = await this.versionFor(p, name, studentId);
      return this.seat(paper, name, studentId, before);
    });
    this.sharing.set(key, mine);
    try {
      return await mine;
    } finally {
      if (this.sharing.get(key) === mine) this.sharing.delete(key);
    }
  }
  private readonly sharing = new Map<string, Promise<unknown>>();

  /** The version a student gets: the one they have, the one they have not written yet, or the one fewer have. */
  private async versionFor(p: PaperRow, name: string, studentId?: string): Promise<{ paper: PaperRow; before?: string }> {
    const { id, round, before = [] } = p.check!;
    const papers = (await this.tables().papers([p.roomCode])).filter((x) => x.check?.id === id && x.check.round === round);
    const seats = await this.tables().seats([...papers.map((x) => x.id), ...before]);
    const now = seats.filter((s) => !before.includes(s.paperId));
    const had = studentId && now.find((s) => s.studentId === studentId);
    if (had) return { paper: papers.find((x) => x.id === had.paperId)! };
    const first = seats.filter((s) => before.includes(s.paperId));
    const byName = first.filter((s) => foldName(s.name) === foldName(name));
    const mine = studentId && first.find((s) => s.studentId === studentId);
    // A name two students share says nothing about whose sheet it was. On a new device it says which version to give, not who it is.
    const was = mine || (byName.length === 1 ? byName[0] : undefined);
    const sure = was && (mine || !studentId || !was.studentId);
    const count = (x: PaperRow) => now.filter((s) => s.paperId === x.id).length;
    const other = was && papers.find((x) => x.check!.version !== before.indexOf(was.paperId) + 1);
    const paper = other ?? [...papers].sort((a, b) => count(a) - count(b) || a.check!.version - b.check!.version)[0] ?? p;
    return { paper, ...(sure && other ? { before: was.id } : {}) };
  }

  private async seat(p: PaperRow, name: string, studentId?: string, before?: string): Promise<{ sheet: SheetRow; paper: PaperRow } | { error: 'closed' | 'full' }> {
    // Again when somebody else took the number, or the same student started on another device, at this moment.
    for (let n = 0; n < 20; n++) {
      const all = await this.tables().seats([p.id]);
      const mine = studentId && all.find((s) => s.studentId === studentId);
      const had = mine && (await this.sheet(p.id, mine.id));
      if (had) return { sheet: had, paper: p };
      if (!p.open) return { error: 'closed' };
      if (all.length >= MAX_SHEETS) return { error: 'full' };
      const taken = new Set(all.map((s) => s.no));
      let no = 0;
      do no = crypto.randomInt(100, 1000); while (taken.has(no));
      const sheet: SheetRow = { id: crypto.randomUUID(), paperId: p.id, key: token(), no, name, startedAt: this.now(), answers: {}, markings: {}, ...(studentId ? { studentId } : {}), ...(before ? { before } : {}) };
      if (await this.tables().addSheet(sheet)) return { sheet, paper: p };
      if (!(await this.paper(p.id))) return { error: 'closed' };
    }
    throw new Error('No sheet could be given.');
  }

  /* ---------- Before and after ---------- */

  private async addRound(roomCode: string, rows: Array<{ id: string; made: ExamPaperMade; check: NonNullable<PaperRow['check']> }>, title: string): Promise<boolean> {
    for (const [i, r] of rows.entries()) {
      const p: PaperRow = { ...r, roomCode, title, createdAt: this.now(), timed: false, markers: 1, open: true, released: false, auto: true, shareToken: token(), markerTokens: { 2: token(), 3: token() } };
      if (await this.tables().addPaper(p, MAX_GROUP_WORK)) continue;
      await this.tables().dropPapers(rows.slice(0, i).map((x) => x.id));
      return false;
    }
    return true;
  }
  /** The first round. False: the classroom has too many papers. */
  addCheck(roomCode: string, pair: [ExamPaperMade, ExamPaperMade], o: { title: string; about: string; refs: string[] }): Promise<boolean> {
    const id = crypto.randomUUID();
    return this.addRound(roomCode, pair.map((made, i) => ({ id: crypto.randomUUID(), made, check: { id, round: 1, version: (i + 1) as 1 | 2, subjectId: made.view.subjectId, refs: o.refs, about: o.about } })), o.title);
  }
  /** The second round: the same two versions, given in this classroom. Asked twice, it is given once. */
  async addAfter(roomCode: string, first: PaperRow[]): Promise<boolean> {
    const rows = [...first].sort((a, b) => a.check!.version - b.check!.version);
    const before = rows.map((p) => p.id);
    const again = (p: PaperRow) => { const h = crypto.createHash('sha256').update(`${p.check!.id}:2:${p.check!.version}`).digest('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`; };
    if (!(await this.addRound(roomCode, rows.map((p) => ({ id: again(p), made: p.made, check: { ...p.check!, round: 2, before } })), rows[0].title))) return false;
    // Nobody writes the «before» once the «after» is given.
    for (const p of rows) await this.tables().changePaper(p.id, (was) => (was.open ? { ...was, open: false } : was));
    return true;
  }
  /** Every paper of a before and after in these classrooms, with its sheets. */
  async checkPapers(roomCodes: string[]): Promise<Array<{ paper: PaperRow; sheets: SheetRow[] }>> {
    const papers = (await this.tables().papers(roomCodes)).filter((p) => p.check);
    const all = await this.tables().sheets(papers.map((p) => p.id));
    return papers.map((paper) => ({ paper, sheets: all.filter((s) => s.paperId === paper.id) }));
  }
  async dropCheck(papers: PaperRow[]): Promise<void> {
    await this.tables().dropPapers(papers.map((p) => p.id));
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

  /** Answers kept while writing. Not kept: the sheet is in, or the time has passed. `sheet` is what is stored now. */
  async keep(p: PaperRow, sheetId: string, raw: unknown, edits?: unknown): Promise<{ kept: boolean; sheet?: SheetRow }> {
    let kept = false;
    const sheet = await this.tables().changeSheet(p.id, sheetId, (s) => {
      const end = this.endOf(p, s);
      // What is written after the time does not replace what was there: it comes with handing in, marked late.
      kept = !s.handedAt && !(end && this.now() > end + GRACE);
      return kept ? { ...s, ...this.merged(p, s, raw, edits) } : s;
    });
    return { kept: kept && Boolean(sheet), ...(sheet ? { sheet } : {}) };
  }

  handIn(p: PaperRow, sheetId: string, raw: unknown, edits?: unknown): Promise<SheetRow | undefined> {
    return this.tables().changeSheet(p.id, sheetId, (s) => (s.handedAt ? s : this.handedIn(p, s, this.merged(p, s, raw, edits))));
  }
  private handedIn(p: PaperRow, s: SheetRow, { answers, times }: Pick<SheetRow, 'answers' | 'times'>): SheetRow {
    const result = markPaper(p.made, answers);
    const at = this.now();
    const end = this.endOf(p, s);
    const lateBy = end && at > end + GRACE ? Math.ceil((at - end) / 60_000) : 0;
    const next: SheetRow = { ...s, answers, ...(times ? { times } : {}), result, handedAt: at, ...(lateBy ? { lateBy } : {}) };
    // Nothing waits for a person, unless an answer could not be read.
    if (p.auto && result.marks.every((m) => m.state !== 'hand')) next.markings = { 1: { by: Object.fromEntries(result.marks.map((m) => [m.id, m.got])), done: true, at } };
    return next;
  }

  /** A sheet somebody started and never handed in: taken as it stands. */
  async collect(p: PaperRow, sheetId: string): Promise<void> {
    await this.tables().changeSheet(p.id, sheetId, (s) => (s.handedAt ? s : this.handedIn(p, s, { answers: cleanAnswers(p.made, s.answers), times: s.times })));
  }
  dropSheet(p: PaperRow, sheetId: string): Promise<boolean> {
    return this.tables().dropSheet(p.id, sheetId);
  }

  /* ---------- Markers ---------- */

  /** What the app marked is filled in for every marker. What waits for a person stays empty. */
  private marking(s: SheetRow, marker: Marker): Marking {
    return s.markings[marker] ?? { by: Object.fromEntries(s.result!.marks.filter((m) => m.state !== 'hand').map((m) => [m.id, m.got])), done: false };
  }

  async desk(p: PaperRow, marker: Marker): Promise<MarkingDesk> {
    const sheets = (await this.tables().sheets([p.id]))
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
  /** The picture is stored already. Refused when the sheet changed meanwhile; without `sheet` it is gone. */
  async addPhoto(p: PaperRow, sheetId: string, item: string, id: string): Promise<{ refused: 'none' | 'closed' | 'full' | null; sheet?: SheetRow }> {
    let refused: 'none' | 'closed' | 'full' | null = 'closed';
    const sheet = await this.tables().changeSheet(p.id, sheetId, (s) => {
      if (this.hasPhoto(s, id)) { refused = null; return s; }
      refused = this.photoRefused(p, s, item);
      if (refused) return s;
      const at = this.now();
      const photo: SheetPhoto = { id, at, ...(s.handedAt ? { after: Math.max(1, Math.ceil((at - s.handedAt) / 60_000)) } : {}) };
      return { ...s, photos: { ...s.photos, [item]: [...(s.photos?.[item] ?? []), photo] } };
    });
    return { refused, ...(sheet ? { sheet } : {}) };
  }
  hasPhoto(s: SheetRow, id: string): boolean {
    return Object.values(s.photos ?? {}).some((all) => all.some((x) => x.id === id));
  }
  mayDropPhoto(p: PaperRow, s: SheetRow, id: string): boolean {
    return this.photosOpen(p, s) && this.hasPhoto(s, id);
  }
  dropPhoto(p: PaperRow, sheetId: string, id: string): Promise<SheetRow | undefined> {
    return this.tables().changeSheet(p.id, sheetId, (s) => (this.hasPhoto(s, id) ? { ...s, photos: Object.fromEntries(Object.entries(s.photos!).map(([k, all]) => [k, all.filter((x) => x.id !== id)] as const).filter(([, all]) => all.length)) } : s));
  }
  /** What the app read in it, kept so that nobody asks twice. */
  async photoRead(p: PaperRow, sheetId: string, id: string, lines: ReadLine[]): Promise<void> {
    await this.tables().changeSheet(p.id, sheetId, (s) => (this.hasPhoto(s, id) ? { ...s, photos: Object.fromEntries(Object.entries(s.photos!).map(([k, all]) => [k, all.map((x) => (x.id === id ? { ...x, lines } : x))])) } : s));
  }
  /** A photograph a marker may see. */
  async photoFor(p: PaperRow, marker: Marker, sheetId: string, id: string): Promise<SheetPhoto | null> {
    const s = await this.sheet(p.id, sheetId);
    if (!s?.handedAt || (marker === 3 && !s.markings[3] && finalMark(s.markings, p.made.view.marks, p.markers).state !== 'third')) return null;
    return Object.values(s.photos ?? {}).flat().find((x) => x.id === id) ?? null;
  }
  async photosOf(p: PaperRow, sheetId: string): Promise<string[]> {
    return Object.values((await this.sheet(p.id, sheetId))?.photos ?? {}).flat().map((x) => x.id);
  }
  async paperIds(codes: string[]): Promise<string[]> {
    return codes.length ? (await this.tables().papers(codes)).map((p) => p.id) : [];
  }
  /** Handwriting is personal too: it goes when the names go. Returns what has to leave the photo store. */
  async forgetPhotos(roomCode: string, before: number): Promise<string[]> {
    const gone: string[] = [];
    for (const x of (await this.tables().seats(await this.paperIds([roomCode]))).filter((s) => s.photos && s.at < before)) {
      let ids: string[] = [];
      await this.tables().changeSheet(x.paperId, x.id, (s) => {
        const { photos, ...rest } = s;
        ids = Object.values(photos ?? {}).flat().map((y) => y.id);
        return photos ? rest : s;
      });
      gone.push(...ids);
    }
    return gone;
  }

  /** What a student typed for one question, with the question. */
  async typed(p: PaperRow, marker: Marker, sheetId: string, item: string): Promise<{ made: ExamPaperMade; answer: string } | null> {
    const s = await this.sheet(p.id, sheetId);
    if (!s?.handedAt || (marker === 3 && !s.markings[3] && finalMark(s.markings, p.made.view.marks, p.markers).state !== 'third')) return null;
    const answer = Object.hasOwn(s.answers, item) ? s.answers[item] : null;
    return typeof answer === 'string' ? { made: p.made, answer } : null;
  }

  /** Null when something is wrong with what was sent. */
  async mark(p: PaperRow, marker: Marker, sheetId: string, raw: { by?: unknown; done?: unknown; remarks?: unknown }): Promise<Marking | null> {
    let mine: Marking | null = null;
    const s = await this.tables().changeSheet(p.id, sheetId, (was) => {
      mine = this.marked(p, marker, was, raw);
      return mine ? { ...was, markings: { ...was.markings, [marker]: mine } } : was;
    });
    return s ? mine : null;
  }
  private marked(p: PaperRow, marker: Marker, s: SheetRow, raw: { by?: unknown; done?: unknown; remarks?: unknown }): Marking | null {
    if (!s.handedAt || !raw.by || typeof raw.by !== 'object') return null;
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
    return { by, done, at: this.now(), ...(remarks && Object.keys(remarks).length ? { remarks } : {}) };
  }

  /** Marks per section of every sheet handed in; what still waits for a person is left out. */
  async sectionsOf(roomCode: string): Promise<Array<{ subjectId: string; name: string; studentId?: string; at: number; sections: SectionScore[] }>> {
    const papers = await this.tables().papers([roomCode]);
    const all = await this.tables().sheets(papers.map((p) => p.id));
    return papers.flatMap((p) => all.filter((s) => s.paperId === p.id && s.handedAt && s.result).map((s) => {
      const final = finalMark(s.markings, p.made.view.marks, p.markers);
      return { subjectId: p.made.view.subjectId, name: s.name, ...(s.studentId ? { studentId: s.studentId } : {}), at: s.handedAt!, sections: sectionScores(p.made.view.questions, s.result!.marks, final.state === 'done' ? itemMarks(s.markings, final.used) : {}) };
    }));
  }

  /* ---------- Privacy ---------- */

  /** As with homework: names and ids go, numbers and marks stay. */
  async pseudonymize(roomCode: string, before: number, language: string | undefined, known: Map<string, string>, ids: Map<string, string>): Promise<number> {
    const all = await this.tables().seats(await this.paperIds([roomCode]));
    const nameFor = homeworkPseudonyms(known, all.map((s) => s.name), language);
    let n = 0;
    for (const x of all) {
      if (x.at >= before && !known.has(x.name)) continue;
      const name = nameFor(x.name, x.studentId, x.studentId ? ids.get(x.studentId) : undefined);
      if (name === x.name && !x.studentId) continue;
      await this.tables().changeSheet(x.paperId, x.id, ({ studentId: _id, ...rest }) => ({ ...rest, name }));
      n += 1;
    }
    return n;
  }

  async export(codes: string[]): Promise<unknown[]> {
    const papers = codes.length ? await this.tables().papers(codes) : [];
    const all = await this.tables().sheets(papers.map((p) => p.id));
    return papers.map((p) => {
      const mine = all.filter((s) => s.paperId === p.id);
      const { shareToken: _s, markerTokens: _m, sheets, ...rest } = this.shown(p, mine);
      return { ...rest, sheets: sheets.map((x, i) => ({ ...x, answers: mine[i].answers, ...(mine[i].photos ? { photos: mine[i].photos } : {}) })) };
    });
  }
}
