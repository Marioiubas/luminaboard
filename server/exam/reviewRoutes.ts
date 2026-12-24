/** Teachers read our questions: the owner of the site invites them, each comes with a private link. */
import type { Express, Request, Response } from 'express';
import { subjectById } from '../../shared/books';
import { MAX_FIELD, MAX_NOTE, type OldNote, type ReadByTeacher, type ReviewCount, type ReviewDesk, type ReviewInvite, type ReviewMark, type ReviewNote, type ReviewOverview, type ReviewSectionView } from '../../shared/exam/review';
import type { Receipts } from '../receipts';
import type { RequestWithAuth } from '../security';
import type { ItemMark } from '../../shared/exam/types';
import { cleanAnswers } from './classStore';
import { coverage } from './coverage';
import { EXAM_BANKS, markPaper } from './paper';
import { printOf } from './print';
import { aboutOf, deskHas, deskSize, reviewDesk, reviewExample, reviewPaper, reviewSection, type Desk } from './reviewDesk';
import type { InviteRow, MarkRow, ReviewStore } from './reviewStore';

interface Deps {
  store: ReviewStore;
  sameSecret: (a: string | undefined | null, b: string | undefined | null) => boolean;
  shareTokenFrom: (req: Request) => string | undefined;
  receipts: Receipts;
}
const CLOSED = 'This link has been closed. What you wrote is kept.';
const whole = (v: unknown): number => Math.max(1, Math.trunc(Number(v)) || 1);
const NO_LINK = 'This link doesn’t work any more. Ask whoever sent it for a new one.';
const line = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const owners = (): string[] => (process.env.OWNER_ACCOUNT ?? '').split(',').map((s) => s.trim()).filter(Boolean);
export const isSiteOwner = (userId: string | undefined | null): boolean => Boolean(userId && owners().includes(userId));

/** False when it has answered already. */
export const asOwner = (req: Request, res: Response, refusal = 'Only the owner of the site can invite teachers.'): boolean => {
  const user = (req as RequestWithAuth).authUser;
  if (isSiteOwner(user?.id)) return true;
  // The first time nobody is the owner yet: the page says what to write on the server, and only somebody who can write there gets further.
  if (!user) res.status(401).json({ error: 'Sign in first.' });
  else res.status(403).json({ error: refusal, ...(owners().length ? {} : { account: user.id }) });
  return false;
};

const subjects = () => coverage().subjects;
const told = (m: MarkRow): ReviewMark => ({ verdict: m.verdict, ...(m.note ? { note: m.note } : {}), at: m.at, ...(m.solved ? { solved: m.solved } : {}) });

/** The question is as it was when this was said. An approval also covers what the teacher could not see, see `printOf`. */
async function stands(desk: Desk, m: MarkRow): Promise<boolean> {
  return deskHas(desk, m.questionId) && (m.verdict !== 'ok' || !m.print || m.print === (await printOf(desk, m.questionId)));
}
const standing = async (desk: Desk, marks: MarkRow[]): Promise<MarkRow[]> => {
  const out: MarkRow[] = [];
  for (const m of marks) if (await stands(desk, m)) out.push(m);
  return out;
};

/** The same name is the same person, however it was typed: two links for one teacher are one opinion. */
export const personOf = (who: string): string => who.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Subjects with the same questions: two directions, one examination. */
const alike = (subjectId: string): string[] => Object.keys(EXAM_BANKS).filter((id) => EXAM_BANKS[id] === EXAM_BANKS[subjectId]);

export interface Approval { /** The last one. */ at: number; /** By how many different people who have said what they teach. */ people: number }
interface Opinions { ok: Map<string, Approval>; /** Approved by one, called wrong by another. */ split: number }
async function opinionsOn(store: ReviewStore, subjectId: string): Promise<Opinions> {
  const marks = alike(subjectId).flatMap((id) => store.marksOn(id)).filter((m) => m.verdict === 'ok');
  if (!marks.length) return { ok: new Map(), split: 0 };
  const desk = await reviewDesk(subjectId), readers = new Map(store.invites().map((i) => [i.id, i]));
  const at = new Map<string, number>(), by = new Map<string, Set<string>>();
  for (const m of marks) {
    if (!deskHas(desk, m.questionId) || !(await stands(await reviewDesk(m.subjectId), m))) continue;
    at.set(m.questionId, Math.max(at.get(m.questionId) ?? 0, m.at));
    const who = readers.get(m.inviteId);
    if (who?.me) (by.get(m.questionId) ?? by.set(m.questionId, new Set()).get(m.questionId)!).add(personOf(who.who));
  }
  // Also one the owner has cleared: two readers do not agree on it. The two directions share questions.
  const wrong = new Set(store.wrong(true).map((m) => m.questionId));
  const ok = new Map([...at].filter(([id]) => !wrong.has(id)).map(([id, t]) => [id, { at: t, people: by.get(id)?.size ?? 0 }]));
  return { ok, split: at.size - ok.size };
}
/** Approved by somebody and called wrong by nobody. Only questions as they are today count. */
export const approvedIn = async (store: ReviewStore, subjectId: string): Promise<Map<string, Approval>> => (await opinionsOn(store, subjectId)).ok;
/** One person is enough even when they came before we asked what they teach. */
export const approvedBy = (ok: Map<string, Approval>, people: number): Set<string> => new Set([...ok].filter(([, a]) => people < 2 || a.people >= people).map(([id]) => id));
const twiceIn = (ok: Map<string, Approval>): number => [...ok.values()].filter((a) => a.people > 1).length;
export async function readByTeachers(store: ReviewStore, subjectId: string): Promise<ReadByTeacher | null> {
  const ok = await approvedIn(store, subjectId), desk = ok.size ? await reviewDesk(subjectId) : null;
  return desk ? { ok: ok.size, twice: twiceIn(ok), of: deskSize(desk), on: Math.max(...[...ok.values()].map((a) => a.at)) } : null;
}

/** Their own answer beside ours. Null when there is nothing the app can compare, or not everything was answered. */
function compared(desk: Desk, id: string, n: number, no: number, said: unknown): { marks?: ItemMark[]; solved: 'same' | 'other' } | null {
  const s = desk.statements.get(id);
  if (s) return typeof said === 'boolean' ? { solved: said === s.right ? 'same' : 'other' } : null;
  const p = reviewPaper(desk, id, n, no);
  if (!p || !said || typeof said !== 'object') return null;
  const marks = markPaper(p, cleanAnswers(p, said)).marks, ours = marks.filter((m) => p.keys[m.id].key.k !== 'written');
  if (!ours.length || ours.some((m) => m.state === 'blank' || m.state === 'hand')) return null;
  return { marks, solved: ours.every((m) => m.state === 'right') ? 'same' : 'other' };
}

export function reviewRoutes(app: Express, { store, sameSecret, shareTokenFrom, receipts }: Deps): void {
  /* The owner: who is invited, and what they said. */
  const shown = async (i: InviteRow): Promise<ReviewInvite> => {
    const marks = store.marksOf(i.id), desk = await reviewDesk(i.subjectId);
    const live = await standing(desk, marks);
    return { id: i.id, subjectId: i.subjectId, who: i.who, token: i.token, open: i.open, createdAt: i.createdAt, ...(marks[0] ? { lastAt: marks[0].at } : {}), ok: live.filter((m) => m.verdict === 'ok').length, fix: live.filter((m) => m.verdict === 'fix').length, ...(i.me ? { me: i.me } : {}), solved: live.filter((m) => m.solved).length, other: live.filter((m) => m.solved === 'other').length };
  };
  app.get('/api/review', async (req, res) => {
    if (!asOwner(req, res)) return;
    const invites: ReviewInvite[] = [], notes: ReviewNote[] = [];
    for (const i of store.invites()) {
      invites.push(await shown(i));
      const desk = await reviewDesk(i.subjectId);
      for (const m of store.marksOf(i.id)) if (m.note || m.verdict === 'fix') notes.push({ id: m.questionId, inviteId: i.id, held: m.verdict === 'fix' && !m.cleared && deskHas(desk, m.questionId), ...(m.cleared ? { cleared: m.cleared } : {}), subjectId: i.subjectId, who: i.who, ref: m.ref, about: m.about, note: m.note ?? '', verdict: m.verdict, at: m.at, changed: !deskHas(desk, m.questionId) });
    }
    const counts: ReviewCount[] = [];
    for (const id of store.subjectsRead().filter((x) => subjects().some((y) => y.id === x))) {
      const { ok, split } = await opinionsOn(store, id);
      counts.push({ subjectId: id, ok: ok.size, twice: twiceIn(ok), split, of: deskSize(await reviewDesk(id)) });
    }
    const body: ReviewOverview = { counts, subjects: subjects().map((s) => ({ id: s.id, name: s.name, grade: subjectById(s.id)?.grade ?? 'C' })), invites, notes: notes.sort((a, b) => b.at - a.at) };
    res.json(body);
  });
  app.post('/api/review/invites', async (req, res) => {
    if (!asOwner(req, res)) return;
    const body = (req.body || {}) as Record<string, unknown>;
    const who = line(body.who, 80);
    if (!subjects().some((s) => s.id === body.subjectId)) return void res.status(400).json({ error: 'Choose a subject.' });
    if (!who) return void res.status(400).json({ error: 'Write the teacher’s name.' });
    const made = store.create(String(body.subjectId), who);
    if (!made) return void res.status(409).json({ error: 'There are too many invitations. Delete one first.' });
    res.status(201).json({ invite: await shown(made), ...(await receipts.saved()) });
  });
  app.patch('/api/review/invites/:id', async (req, res) => {
    if (!asOwner(req, res)) return;
    const i = store.invite(String(req.params.id));
    if (!i) return void res.status(404).json({ error: 'There is no such invitation.' });
    const invite = await shown(store.setOpen(i, (req.body as { open?: unknown } | undefined)?.open === true));
    res.json({ invite, ...(await receipts.saved()) });
  });
  /* The owner has read a remark and the question is right as it is, or it is not. */
  app.post('/api/review/invites/:id/remarks/:question', async (req, res) => {
    if (!asOwner(req, res)) return;
    const invite = String(req.params.id), question = String(req.params.question);
    await receipts.latest('review_marks', `${invite}:${question}`);
    if (!store.clear(invite, question, (req.body as { cleared?: unknown } | undefined)?.cleared === true)) return void res.status(404).json({ error: 'There is no such remark.' });
    res.json(await receipts.saved());
  });
  app.delete('/api/review/invites/:id', async (req, res) => {
    if (!asOwner(req, res)) return;
    store.remove(String(req.params.id));
    res.json({ ok: true, ...(await receipts.saved()) });
  });

  /* The reader: a link for one subject. */
  const reader = (req: Request, res: Response): InviteRow | null => {
    const token = shareTokenFrom(req);
    const i = token ? store.invites().find((x) => sameSecret(token, x.token)) : undefined;
    if (!i) res.status(404).json({ error: NO_LINK });
    return i ?? null;
  };
  app.get('/api/review/desk', async (req, res) => {
    const i = reader(req, res);
    if (!i) return;
    const desk = await reviewDesk(i.subjectId);
    const body: ReviewDesk = {
      subjectId: i.subjectId, name: subjects().find((s) => s.id === i.subjectId)?.name ?? '', open: i.open, sections: desk.sections, ...(i.me ? { me: i.me } : {}),
      mine: Object.fromEntries((await standing(desk, store.marksOf(i.id))).map((m) => [m.questionId, told(m)])),
    };
    res.json(body);
  });
  app.post('/api/review/desk/me', async (req, res) => {
    const i = reader(req, res);
    if (!i) return;
    if (!i.open) return void res.status(409).json({ error: CLOSED });
    const body = (req.body || {}) as Record<string, unknown>, field = line(body.field, MAX_FIELD);
    if (!field) return void res.status(400).json({ error: 'Write your specialty.' });
    if (body.teaches !== true || body.apart !== true) return void res.status(400).json({ error: 'We need both statements to count your opinion.' });
    res.json({ me: store.setReader(i, field).me, ...(await receipts.saved()) });
  });
  app.get('/api/review/desk/section', async (req, res) => {
    const i = reader(req, res);
    if (!i) return;
    const desk = await reviewDesk(i.subjectId), ref = String(req.query.ref ?? '');
    const found = reviewSection(desk, ref);
    if (!found) return void res.status(404).json({ error: 'There is no such section.' });
    const old: OldNote[] = store.marksOf(i.id).filter((m) => m.ref === ref && m.note && !deskHas(desk, m.questionId)).map((m) => ({ about: m.about, note: m.note!, at: m.at }));
    const body: ReviewSectionView = { ref, ...found, old };
    res.json(body);
  });
  app.get('/api/review/desk/questions/:id', async (req, res) => {
    const i = reader(req, res);
    if (!i) return;
    const found = reviewExample(await reviewDesk(i.subjectId), String(req.params.id), Number(req.query.n), whole(req.query.no));
    if (!found) return void res.status(404).json({ error: 'There is no such question.' });
    res.json({ example: found });
  });
  /* Their answer, before they see ours. Nothing is kept until they give an opinion. */
  app.post('/api/review/desk/questions/:id/try', async (req, res) => {
    const i = reader(req, res);
    if (!i) return;
    const body = (req.body || {}) as Record<string, unknown>;
    const found = compared(await reviewDesk(i.subjectId), String(req.params.id), whole(body.n), whole(body.no), body.said);
    if (!found) return void res.status(400).json({ error: 'Answer every part first, in a form the app can read, or look at our answer.' });
    res.json(found);
  });
  app.post('/api/review/desk/questions/:id', async (req, res) => {
    const i = reader(req, res);
    if (!i) return;
    if (!i.open) return void res.status(409).json({ error: CLOSED });
    if (!i.me) return void res.status(409).json({ error: 'Write your specialty first, on the first page.' });
    const body = (req.body || {}) as Record<string, unknown>, id = String(req.params.id);
    const desk = await reviewDesk(i.subjectId), n = whole(body.n);
    const about = aboutOf(desk, id, n);
    if (!about) return void res.status(409).json({ error: 'This question has changed. Load the page again.' });
    if (body.verdict === null) {
      await receipts.latest('review_marks', `${i.id}:${id}`);
      const mark = store.mark(i, id, null);
      return void res.json({ mark, ...(await receipts.saved()) });
    }
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, MAX_NOTE) : '';
    if (body.verdict !== 'ok' && body.verdict !== 'fix') return void res.status(400).json({ error: 'Say whether the question is right.' });
    if (body.verdict === 'fix' && !note) return void res.status(400).json({ error: 'Write what is wrong.' });
    const print = body.verdict === 'ok' ? await printOf(desk, id) : undefined;
    const solved = compared(desk, id, n, whole(body.no), body.said)?.solved;
    await receipts.latest('review_marks', `${i.id}:${id}`);
    const mark = store.mark(i, id, { verdict: body.verdict, ...(solved ? { solved } : {}), ...(note ? { note } : {}), ...about, n, ...(print ? { print } : {}) });
    res.json({ mark, ...(await receipts.saved()) });
  });
}
