/** Practice papers (open to everyone) and class papers (the teacher's, their students' and the markers'). */
import type { Express, NextFunction, Request, Response } from 'express';
import type { Marker } from '../../shared/exam/marking';
import type { ReadByTeacher } from '../../shared/exam/review';
import { REMARKS_IN, type ExamAnswers } from '../../shared/exam/types';
import { essayRemarks } from '../ai/essayEngine';
import { SAFE_WITHIN, type Receipts } from '../receipts';
import type { Allowed, Gate } from './allowed';
import type { ClassExams } from './classStore';
import { coverage } from './coverage';
import { openPaper, sealPaper } from './sealed';
import { EXAM_BANKS, examParts, examSections, makePaper, markPaper, type ExamPaperMade } from './paper';

interface Deps {
  store: ClassExams;
  /** How many questions of a subject a teacher has approved. */
  read: (subjectId: string) => Promise<ReadByTeacher | null>;
  /** Subjects somebody has begun to read. */
  begun: () => string[];
  isRoomTeacher: (req: Request, code: string | undefined | null) => boolean;
  sameSecret: (a: string | undefined | null, b: string | undefined | null) => boolean;
  shareTokenFrom: (req: Request) => string | undefined;
  studentIdFor: (key: unknown) => string | undefined;
  /** Makes the student a member of the class, as homework does. */
  seen: (roomCode: string, studentId: string, name: string) => void;
  /** What somebody is told is safe has reached the copy that outlives this server. */
  receipts: Receipts;
  /** What teachers said of the questions decides which are given. */
  gate: Gate;
  /** Counts what is asked of the AI. */
  aiLimit: (req: Request, res: Response, next: NextFunction) => void;
}
const NO_PAPER = 'There is no such paper.';
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const HELD = 'A teacher has found a mistake in the questions of this part, so they are not given until it is corrected. Choose another part or section.';
const FEW = 'There are not enough questions approved by a teacher here yet. Choose something else, or give all the questions.';
const isBank = (v: unknown): v is string => typeof v === 'string' && Object.hasOwn(EXAM_BANKS, v);
const made = (subject: unknown, seed: unknown, scope: unknown, allowed?: Allowed | null): ExamPaperMade | null =>
  isBank(subject) ? makePaper(subject, Number(seed), typeof scope === 'string' ? scope : 'full', allowed) : null;

export function examRoutes(app: Express, { store, read, begun, isRoomTeacher, sameSecret, shareTokenFrom, studentIdFor, seen, receipts, gate, aiLimit }: Deps): void {
  /** The paper without what is held back. */
  const given = async (subject: unknown, seed: unknown, scope: unknown) => made(subject, seed, scope, isBank(subject) ? await gate.given(subject) : null);
  const none = (res: Response, body: { subject?: unknown; seed?: unknown; scope?: unknown }) => void (made(body.subject, body.seed, body.scope) ? res.status(409).json({ error: HELD }) : res.status(404).json({ error: NO_PAPER }));
  /** Remarks on one typed answer. No name goes with it. */
  const remarksOn = async (res: Response, p: ExamPaperMade, item: unknown, answer: unknown) => {
    const q = p.view.questions.find((x) => x.items.some((i) => i.id === item && i.typed));
    const i = q?.items.find((x) => x.id === item);
    if (!q || !i || !REMARKS_IN.includes(p.view.subjectId) || typeof answer !== 'string') return void res.status(404).json({ error: NO_PAPER });
    const key = p.keys[i.id].key;
    try {
      const remarks = await essayRemarks({ ask: i.ask, reading: q.reading, second: q.second, criteria: key.k === 'written' ? key.criteria.map((c) => c.text) : [], answer });
      if (!remarks) return void res.status(503).json({ error: 'Lumina can’t read texts now. Write your own remarks.' });
      res.json({ remarks });
    } catch (err) {
      console.warn('[exam] remarks failed:', err instanceof Error ? err.message : err);
      res.status(502).json({ error: 'Lumina didn’t answer. Try again in a while.' });
    }
  };

  /* Practice: nothing is kept. The answers stay here until the paper is handed in. */
  app.get('/api/exam/subjects', (_req, res) => {
    res.json({ subjects: Object.keys(EXAM_BANKS).map((id) => ({ id, parts: examParts(id), sections: examSections(id) })) });
  });
  /* For every line of the decision, what there is and what is missing. */
  app.get('/api/coverage', async (_req, res) => {
    const table = coverage(), some = new Set(begun());
    const subjects = [];
    for (const s of table.subjects) {
      const by = some.has(s.id) ? await read(s.id) : null;
      subjects.push(by ? { ...s, read: by } : s);
    }
    res.json({ ...table, subjects });
  });
  app.get('/api/exam/paper', async (req, res) => {
    const p = await given(req.query.subject, req.query.seed, req.query.scope);
    if (!p) return none(res, req.query);
    res.json({ ...p.view, sealed: sealPaper(p) });
  });
  /** The paper somebody started. When its questions have changed since, the one they took with them. */
  const started = async (body: Record<string, unknown>): Promise<{ p: ExamPaperMade } | { changed: boolean }> => {
    const p = typeof body.scope === 'string' ? await given(body.subject, body.seed, body.scope) : null;
    if (p && body.rev === p.view.rev) return { p };
    const own = openPaper(body.sealed);
    return own && own.view.rev === body.rev ? { p: own } : { changed: Boolean(p) };
  };
  app.post('/api/exam/mark', async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const s = await started(body);
    if (!('p' in s)) return void (s.changed ? res.status(409).json({ error: 'The questions of this paper have changed since you started. Start it again.' }) : res.status(404).json({ error: NO_PAPER }));
    res.json(markPaper(s.p, (body.answers && typeof body.answers === 'object' && !Array.isArray(body.answers) ? body.answers : {}) as ExamAnswers));
  });

  app.post('/api/exam/remarks', aiLimit, async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const s = await started(body);
    if (!('p' in s)) return void res.status(404).json({ error: NO_PAPER });
    void remarksOn(res, s.p, body.item, body.answer);
  });

  /* A class's papers: its teacher. */
  const code = (req: Request) => String(req.params.code ?? '').trim().toUpperCase();
  const refuse = (res: Response) => void res.status(403).json({ error: 'Only the teacher of this classroom can see this.' });
  app.get('/api/rooms/:code/exams', (req, res) => {
    if (!isRoomTeacher(req, code(req))) return refuse(res);
    res.json({ papers: store.list(code(req)) });
  });
  app.post('/api/rooms/:code/exams', async (req, res) => {
    if (!isRoomTeacher(req, code(req))) return refuse(res);
    const body = (req.body || {}) as Record<string, unknown>;
    const checked = body.approved === true && isBank(body.subject);
    const p = checked ? made(body.subject, body.seed, body.scope, await gate.approved(body.subject as string)) : await given(body.subject, body.seed, body.scope);
    if (!p) return checked ? void res.status(409).json({ error: FEW }) : none(res, body);
    const paper = store.create(code(req), p, { title: text(body.title, 120) || p.view.subject, timed: body.timed !== false, markers: body.markers === 2 ? 2 : 1 });
    if (!paper) return void res.status(409).json({ error: 'This classroom has too many papers. Delete one first.' });
    res.status(201).json({ paper, ...(await receipts.saved()) });
  });
  /** The teacher's paper, or nothing: whether it exists is not told apart. */
  const mine = async (req: Request, res: Response) => {
    await receipts.latest('exam_papers', String(req.params.id));
    if (req.params.sheet) await receipts.latest('exam_sheets', String(req.params.sheet));
    const p = store.paper(String(req.params.id));
    if (p && isRoomTeacher(req, p.roomCode)) return p;
    res.status(404).json({ error: NO_PAPER });
    return null;
  };
  app.patch('/api/exams/:id', async (req, res) => {
    const p = await mine(req, res);
    if (!p) return;
    const paper = store.update(p.id, (req.body || {}) as Record<string, unknown>);
    res.json({ paper, ...(await receipts.saved()) });
  });
  app.delete('/api/exams/:id', async (req, res) => {
    const p = await mine(req, res);
    if (!p) return;
    store.remove(p.id);
    res.json({ ok: true, ...(await receipts.saved()) });
  });
  app.post('/api/exams/:id/sheets/:sheet/collect', async (req, res) => {
    const p = await mine(req, res);
    if (!p) return;
    store.collect(p, String(req.params.sheet));
    const paper = store.view(p);
    res.json({ paper, ...(await receipts.saved()) });
  });
  app.delete('/api/exams/:id/sheets/:sheet', async (req, res) => {
    const p = await mine(req, res);
    if (!p) return;
    store.dropSheet(p, String(req.params.sheet));
    const paper = store.view(p);
    res.json({ paper, ...(await receipts.saved()) });
  });

  /* Marking: the teacher is the first marker, the others come with their own link. */
  const asMarker = (req: Request, res: Response): { p: NonNullable<ReturnType<ClassExams['paper']>>; marker: Marker } | null => {
    const p = store.paper(String(req.params.id));
    const link = shareTokenFrom(req);
    if (p && !link && isRoomTeacher(req, p.roomCode)) return { p, marker: 1 };
    for (const m of [2, 3] as const) if (p && p.markers === 2 && link && sameSecret(link, p.markerTokens[m])) return { p, marker: m };
    res.status(404).json({ error: NO_PAPER });
    return null;
  };
  app.get('/api/exams/:id/marking', (req, res) => {
    const who = asMarker(req, res);
    if (who) res.json(store.desk(who.p, who.marker));
  });
  app.post('/api/exams/:id/marking/:sheet', async (req, res) => {
    await receipts.latest('exam_papers', String(req.params.id));
    await receipts.latest('exam_sheets', String(req.params.sheet));
    const who = asMarker(req, res);
    if (!who) return;
    if (who.p.released && who.marker !== 1) return void res.status(409).json({ error: 'The marks have been given to the class and no longer change.' });
    const mine = store.mark(who.p, who.marker, String(req.params.sheet), (req.body || {}) as Record<string, unknown>);
    if (!mine) return void res.status(400).json({ error: 'These marks can’t be saved. Give every answer a mark within its limits.' });
    res.json({ mine, ...(await receipts.saved()) });
  });

  app.post('/api/exams/:id/marking/:sheet/remarks', aiLimit, (req, res) => {
    const who = asMarker(req, res);
    if (!who) return;
    const item = (req.body as { item?: unknown } | undefined)?.item;
    const t = typeof item === 'string' ? store.typed(who.p, who.marker, String(req.params.sheet), item) : null;
    if (!t) return void res.status(404).json({ error: NO_PAPER });
    void remarksOn(res, t.made, item, t.answer);
  });

  /* Students: the class's link, then their own sheet's key. */
  const shared = (req: Request, res: Response) => {
    const p = store.paper(String(req.params.id));
    if (p && sameSecret(shareTokenFrom(req), p.shareToken)) return p;
    res.status(404).json({ error: NO_PAPER });
    return null;
  };
  app.get('/api/exams/:id/about', (req, res) => {
    const p = shared(req, res);
    if (p) res.json({ title: p.title, subject: p.made.view.subject, minutes: p.timed ? p.made.view.minutes : null, marks: p.made.view.marks, open: p.open });
  });
  app.post('/api/exams/:id/start', async (req, res) => {
    const p = shared(req, res);
    if (!p) return;
    const body = (req.body || {}) as Record<string, unknown>;
    const name = text(body.name, 80);
    if (!name) return void res.status(400).json({ error: 'Student name is required.' });
    const studentId = studentIdFor(body.studentKey);
    const r = store.start(p, name, studentId);
    if ('error' in r) return void res.status(409).json({ error: r.error === 'closed' ? 'Your teacher has closed this paper.' : 'This paper already has as many sheets as it can take.' });
    if (studentId) seen(p.roomCode, studentId, name);
    // When the copy is late the student writes all the same, and their page asks until it is there.
    res.status(201).json({ sheetId: r.sheet.id, sheetKey: r.sheet.key, sheet: store.mine(p, r.sheet), ...(await receipts.saved(SAFE_WITHIN)) });
  });
  const own = async (req: Request, res: Response) => {
    const p = shared(req, res);
    if (!p) return null;
    await receipts.latest('exam_sheets', String(req.params.sheet));
    const s = store.byKey(p, String(req.params.sheet), String(req.headers['x-sheet-key'] ?? ''), sameSecret);
    if (s) return { p, s };
    res.status(404).json({ error: NO_PAPER });
    return null;
  };
  app.get('/api/exams/:id/mine/:sheet', async (req, res) => {
    const o = await own(req, res);
    if (o) res.json({ sheet: store.mine(o.p, o.s) });
  });
  /* Nothing waits between reading the sheet and writing it, so two requests can't undo each other. */
  app.post('/api/exams/:id/mine/:sheet', async (req, res) => {
    const o = await own(req, res);
    if (!o) return;
    const body = (req.body || {}) as Record<string, unknown>;
    if (body.handIn === true) {
      const s = store.handIn(o.p, o.s, body.answers, body.edits);
      const { safe } = await receipts.saved(SAFE_WITHIN);
      return void res.json({ safe, sheet: store.mine(o.p, s) });
    }
    const kept = store.keep(o.p, o.s, body.answers, body.edits) && (await receipts.saved(SAFE_WITHIN)).safe;
    // What the student wrote on another device comes back with it.
    res.json({ kept, sheet: store.mine(o.p, store.again(o.s)) });
  });
}
