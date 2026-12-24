/** Teachers read our questions: the owner of the site invites them, each comes with a private link. */
import type { Express, Request, Response } from 'express';
import { subjectById } from '../../shared/books';
import { MAX_NOTE, type OldNote, type ReadByTeacher, type ReviewDesk, type ReviewInvite, type ReviewMark, type ReviewNote, type ReviewOverview, type ReviewSectionView } from '../../shared/exam/review';
import type { Receipts } from '../receipts';
import type { RequestWithAuth } from '../security';
import { coverage } from './coverage';
import { printOf } from './print';
import { aboutOf, deskHas, deskSize, reviewDesk, reviewExample, reviewSection, type Desk } from './reviewDesk';
import type { InviteRow, MarkRow, ReviewStore } from './reviewStore';

interface Deps {
  store: ReviewStore;
  sameSecret: (a: string | undefined | null, b: string | undefined | null) => boolean;
  shareTokenFrom: (req: Request) => string | undefined;
  receipts: Receipts;
}
const NO_LINK = 'This link doesn’t work any more. Ask whoever sent it for a new one.';
const line = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const owners = (): string[] => (process.env.OWNER_ACCOUNT ?? '').split(',').map((s) => s.trim()).filter(Boolean);
export const isSiteOwner = (userId: string | undefined | null): boolean => Boolean(userId && owners().includes(userId));

const subjects = () => coverage().subjects;
const told = (m: MarkRow): ReviewMark => ({ verdict: m.verdict, ...(m.note ? { note: m.note } : {}), at: m.at });

/** The question is as it was when this was said. An approval also covers what the teacher could not see, see `printOf`. */
async function stands(desk: Desk, m: MarkRow): Promise<boolean> {
  return deskHas(desk, m.questionId) && (m.verdict !== 'ok' || !m.print || m.print === (await printOf(desk, m.questionId)));
}
const standing = async (desk: Desk, marks: MarkRow[]): Promise<MarkRow[]> => {
  const out: MarkRow[] = [];
  for (const m of marks) if (await stands(desk, m)) out.push(m);
  return out;
};

/** Approved by somebody and called wrong by nobody, with the time of the last approval. Only questions as they are today count. */
export async function approvedIn(store: ReviewStore, subjectId: string): Promise<Map<string, number>> {
  const ok = new Map<string, number>();
  const marks = store.marksOn(subjectId);
  if (!marks.length) return ok;
  for (const m of await standing(await reviewDesk(subjectId), marks)) if (m.verdict === 'ok') ok.set(m.questionId, Math.max(ok.get(m.questionId) ?? 0, m.at));
  // Also one the owner has cleared: two readers do not agree on it. The two directions share questions.
  store.wrong(true).forEach((m) => ok.delete(m.questionId));
  return ok;
}
export async function readByTeachers(store: ReviewStore, subjectId: string): Promise<ReadByTeacher | null> {
  const ok = await approvedIn(store, subjectId), desk = ok.size ? await reviewDesk(subjectId) : null;
  return desk ? { ok: ok.size, of: deskSize(desk), on: Math.max(...ok.values()) } : null;
}

export function reviewRoutes(app: Express, { store, sameSecret, shareTokenFrom, receipts }: Deps): void {
  /* The owner: who is invited, and what they said. */
  const asOwner = (req: Request, res: Response): boolean => {
    const user = (req as RequestWithAuth).authUser;
    if (isSiteOwner(user?.id)) return true;
    // The first time nobody is the owner yet: the page says what to write on the server, and only somebody who can write there gets further.
    if (!user) res.status(401).json({ error: 'Sign in first.' });
    else res.status(403).json({ error: 'Only the owner of the site can invite teachers.', ...(owners().length ? {} : { account: user.id }) });
    return false;
  };
  const shown = async (i: InviteRow): Promise<ReviewInvite> => {
    const marks = store.marksOf(i.id), desk = await reviewDesk(i.subjectId);
    const live = await standing(desk, marks);
    return { id: i.id, subjectId: i.subjectId, who: i.who, token: i.token, open: i.open, createdAt: i.createdAt, ...(marks[0] ? { lastAt: marks[0].at } : {}), ok: live.filter((m) => m.verdict === 'ok').length, fix: live.filter((m) => m.verdict === 'fix').length };
  };
  app.get('/api/review', async (req, res) => {
    if (!asOwner(req, res)) return;
    const invites: ReviewInvite[] = [], notes: ReviewNote[] = [];
    for (const i of store.invites()) {
      invites.push(await shown(i));
      const desk = await reviewDesk(i.subjectId);
      for (const m of store.marksOf(i.id)) if (m.note || m.verdict === 'fix') notes.push({ id: m.questionId, inviteId: i.id, held: m.verdict === 'fix' && !m.cleared && deskHas(desk, m.questionId), ...(m.cleared ? { cleared: m.cleared } : {}), subjectId: i.subjectId, who: i.who, ref: m.ref, about: m.about, note: m.note ?? '', verdict: m.verdict, at: m.at, changed: !deskHas(desk, m.questionId) });
    }
    const body: ReviewOverview = { subjects: subjects().map((s) => ({ id: s.id, name: s.name, grade: subjectById(s.id)?.grade ?? 'C' })), invites, notes: notes.sort((a, b) => b.at - a.at) };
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
      subjectId: i.subjectId, name: subjects().find((s) => s.id === i.subjectId)?.name ?? '', open: i.open, sections: desk.sections,
      mine: Object.fromEntries((await standing(desk, store.marksOf(i.id))).map((m) => [m.questionId, told(m)])),
    };
    res.json(body);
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
    const found = reviewExample(await reviewDesk(i.subjectId), String(req.params.id), Number(req.query.n), Math.max(1, Math.trunc(Number(req.query.no)) || 1));
    if (!found) return void res.status(404).json({ error: 'There is no such question.' });
    res.json({ example: found });
  });
  app.post('/api/review/desk/questions/:id', async (req, res) => {
    const i = reader(req, res);
    if (!i) return;
    if (!i.open) return void res.status(409).json({ error: 'This link has been closed. What you wrote is kept.' });
    const body = (req.body || {}) as Record<string, unknown>, id = String(req.params.id);
    const desk = await reviewDesk(i.subjectId), n = Math.max(1, Math.trunc(Number(body.n)) || 1);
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
    await receipts.latest('review_marks', `${i.id}:${id}`);
    const mark = store.mark(i, id, { verdict: body.verdict, ...(note ? { note } : {}), ...about, n, ...(print ? { print } : {}) });
    res.json({ mark, ...(await receipts.saved()) });
  });
}
