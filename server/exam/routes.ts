/** Practice papers (open to everyone) and class papers (the teacher's, their students' and the markers'). */
import { AIKeyRejectedError } from '../ai/anthropicClient';
import crypto from 'node:crypto';
import type { Express, NextFunction, Request, Response } from 'express';
import type { Marker } from '../../shared/exam/marking';
import type { ReadByTeacher } from '../../shared/exam/review';
import { REMARKS_IN, type ExamAnswers } from '../../shared/exam/types';
import { essayRemarks } from '../ai/essayEngine';
import type { PhotoStore } from '../photos';
import { pictureIn, readingOf } from '../photoRoutes';
import { SAFE_WITHIN, type Receipts } from '../receipts';
import type { Allowed, Gate } from './allowed';
import type { ClassExams } from './classStore';
import { coverage } from './coverage';
import { openPaper, sealPaper } from './sealed';
import { EXAM_BANKS, examParts, examSections, makePaper, markPaper, type ExamPaperMade } from './paper';

interface Deps {
  store: ClassExams;
  photos: () => PhotoStore;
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
const NO_PHOTO = 'This photo is no longer here. Photos are deleted after 90 days.';
const FEW_TWICE = 'There are not enough questions here yet that two teachers have approved. Choose something else, or ask for one teacher.';
const FEW = 'There are not enough questions approved by a teacher here yet. Choose something else, or give all the questions.';
const isBank = (v: unknown): v is string => typeof v === 'string' && Object.hasOwn(EXAM_BANKS, v);
const made = (subject: unknown, seed: unknown, scope: unknown, allowed?: Allowed | null): ExamPaperMade | null =>
  isBank(subject) ? makePaper(subject, Number(seed), typeof scope === 'string' ? scope : 'full', allowed) : null;

export function examRoutes(app: Express, { store, photos, read, begun, isRoomTeacher, sameSecret, shareTokenFrom, studentIdFor, seen, receipts, gate, aiLimit }: Deps): void {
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
      if (err instanceof AIKeyRejectedError) return void res.status(503).json({ error: err.message });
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

  /* A photographed page of somebody's own work, for them to check and correct. The photo is not kept. */
  app.post('/api/read-work', aiLimit, async (req, res) => {
    const jpeg = pictureIn(req, res);
    const lines = jpeg && (await readingOf(res, jpeg, 'work'));
    if (lines) res.json({ lines });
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
    const checked = (body.approved === true || body.approved === 'two') && isBank(body.subject);
    const p = checked ? made(body.subject, body.seed, body.scope, await gate.approved(body.subject as string, body.approved === 'two' ? 2 : 1)) : await given(body.subject, body.seed, body.scope);
    if (!p) return checked ? void res.status(409).json({ error: body.approved === 'two' ? FEW_TWICE : FEW }) : none(res, body);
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
    // The photographs first: if they cannot be deleted now, nothing is, and it can be asked again.
    await photos().dropOwners([p.id]);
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
    await photos().drop(store.photosOf(p, String(req.params.sheet)));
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

  const sendPhoto = async (res: Response, id: string) => {
    const data = await photos().get(id);
    if (!data) return void res.status(404).json({ error: NO_PHOTO });
    res.set({ 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }).send(data);
  };
  app.get('/api/exams/:id/marking/:sheet/photos/:photo', async (req, res) => {
    const who = asMarker(req, res);
    if (!who) return;
    const photo = store.photoFor(who.p, who.marker, String(req.params.sheet), String(req.params.photo));
    if (!photo) return void res.status(404).json({ error: NO_PHOTO });
    await sendPhoto(res, photo.id);
  });
  /* Read by the app when a marker asks. It helps to see where a mistake may be; the marks are the marker's. */
  app.post('/api/exams/:id/marking/:sheet/photos/:photo/read', aiLimit, async (req, res) => {
    const who = asMarker(req, res);
    if (!who) return;
    const sheet = String(req.params.sheet);
    const photo = store.photoFor(who.p, who.marker, sheet, String(req.params.photo));
    if (!photo) return void res.status(404).json({ error: NO_PHOTO });
    if (photo.lines) return void res.json({ lines: photo.lines });
    const data = await photos().get(photo.id);
    if (!data) return void res.status(404).json({ error: NO_PHOTO });
    const lines = await readingOf(res, data, 'work');
    if (!lines) return;
    store.photoRead(who.p, sheet, photo.id, lines);
    res.json({ lines });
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
  app.get('/api/exams/:id/mine/:sheet/photos/:photo', async (req, res) => {
    const o = await own(req, res);
    if (!o) return;
    if (!store.hasPhoto(o.s, String(req.params.photo))) return void res.status(404).json({ error: NO_PHOTO });
    await sendPhoto(res, String(req.params.photo));
  });
  app.post('/api/exams/:id/mine/:sheet/photos/:item', async (req, res) => {
    const o = await own(req, res);
    if (!o) return;
    const item = String(req.params.item);
    const refuse = (why: 'none' | 'closed' | 'full') => void res.status(why === 'none' ? 404 : 409).json({
      error: why === 'none' ? NO_PAPER : why === 'full' ? 'No more photos fit here. Delete one first.' : 'Photos are no longer taken for this paper. Give your pages to your teacher.',
    });
    // Sent again because the answer was lost on the way, it is the same photo.
    const key = (req.body as { key?: unknown } | undefined)?.key;
    const id = typeof key === 'string' && key ? crypto.createHash('sha256').update(`${o.s.id}:${item}:${key.slice(0, 80)}`).digest('base64url').slice(0, 20) : crypto.randomBytes(12).toString('base64url');
    if (store.hasPhoto(o.s, id)) return void res.json({ ...(await receipts.saved(SAFE_WITHIN)), sheet: store.mine(o.p, o.s) });
    const no = store.photoRefused(o.p, o.s, item);
    if (no) return refuse(no);
    const jpeg = pictureIn(req, res);
    if (!jpeg) return;
    if (!(await photos().put(id, o.p.id, jpeg))) return void res.status(507).json({ error: 'There is no room for more photos now. Give your pages to your teacher.' });
    if (!store.addPhoto(o.p, o.s.id, item, id)) {
      await photos().drop([id]);
      return refuse(store.photoRefused(o.p, store.again(o.s), item) ?? 'closed');
    }
    const saved = await receipts.saved(SAFE_WITHIN);
    res.status(201).json({ ...saved, sheet: store.mine(o.p, store.again(o.s)) });
  });
  app.delete('/api/exams/:id/mine/:sheet/photos/:photo', async (req, res) => {
    const o = await own(req, res);
    if (!o) return;
    const photo = String(req.params.photo);
    if (!store.mayDropPhoto(o.p, o.s, photo)) return void res.status(409).json({ error: 'This photo can no longer be changed.' });
    await photos().drop([photo]);
    store.dropPhoto(o.p, o.s.id, photo);
    const saved = await receipts.saved(SAFE_WITHIN);
    res.json({ ...saved, sheet: store.mine(o.p, store.again(o.s)) });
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
