/** The owner of the site writes down the schools of the trial; each has a private link; each lesson is reported from its classroom. */
import type { Express, Request, Response } from 'express';
import { MAX_SAY, MEASURES, RULES, resultsOf, type Again, type Comparison, type PilotDesk, type PilotOverview, type Targets } from '../../shared/pilot';
import { sameSecret, shareTokenFrom } from '../access';
import { asOwner } from '../exam/reviewRoutes';
import type { Receipts } from '../receipts';
import { roomManager } from '../roomManager';
import { lessonOf, numbersOf } from './numbers';
import { reportId, type PilotStore, type SiteRow } from './store';

interface Deps { store: PilotStore; receipts: Receipts; isRoomTeacher: (req: Request, code: string) => boolean }
type Body = Record<string, unknown>;
const NO_LINK = 'This link doesn’t work any more. Ask whoever sent it for a new one.';
const CLOSED = 'The trial of this school has ended.';
const ONLY_OWNER = 'Only the owner of the site sees the trial.';
const line = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const inside = (v: unknown, min: number, max: number): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null);

/** Null when one of them is not a number that makes sense. */
function targetsIn(v: unknown): Targets | null {
  const got = MEASURES.map((m) => [m, inside((v as Body | undefined)?.[m], RULES[m].min, RULES[m].max)] as const);
  return got.every(([, n]) => n !== null) ? (Object.fromEntries(got) as Targets) : null;
}
const classIn = (v: unknown): Comparison['with'] | null => {
  const b = (v ?? {}) as Body, n = inside(b.n, 5, 200), before = inside(b.before, 0, 100), after = inside(b.after, 0, 100);
  return n === null || before === null || after === null ? null : { n: Math.round(n), before, after };
};

export function pilotRoutes(app: Express, { store, receipts, isRoomTeacher }: Deps): void {
  const deskOf = ({ token: _private, ...site }: SiteRow): PilotDesk => {
    const reports = store.reports(site.id);
    return { site, reports, results: resultsOf(reports, site.targets) };
  };

  /* The owner */
  app.get('/api/pilot', (req, res) => {
    if (!asOwner(req, res, ONLY_OWNER)) return;
    const sites = store.sites().map((s) => ({ ...deskOf(s), token: s.token }));
    const ours = Object.fromEntries(MEASURES.map((m) => [m, RULES[m].target])) as Targets;
    const body: PilotOverview = { sites, all: resultsOf(sites.flatMap((s) => s.reports), ours) };
    res.json(body);
  });
  app.post('/api/pilot/sites', async (req, res) => {
    if (!asOwner(req, res, ONLY_OWNER)) return;
    const b = (req.body || {}) as Body, name = line(b.name, 100), weeks = inside(b.weeks, 1, 40), targets = targetsIn(b.targets);
    if (!name) return void res.status(400).json({ error: 'Write the name of the school.' });
    if (weeks === null || !targets) return void res.status(400).json({ error: 'One of the numbers is out of its limits.' });
    const made = store.create(name, Math.round(weeks), targets);
    if (!made) return void res.status(409).json({ error: 'There are too many schools. Delete one first.' });
    res.status(201).json({ id: made.id, ...(await receipts.saved()) });
  });
  app.patch('/api/pilot/sites/:id', async (req, res) => {
    if (!asOwner(req, res, ONLY_OWNER)) return;
    await receipts.latest('pilot_sites', String(req.params.id));
    const site = store.site(String(req.params.id)), b = (req.body || {}) as Body;
    if (!site) return void res.status(404).json({ error: 'There is no such school.' });
    // Whether the trial goes on, and nothing else: the goals are never changed.
    store.setOpen(site, b.open === true);
    res.json(await receipts.saved());
  });
  app.delete('/api/pilot/sites/:id', async (req, res) => {
    if (!asOwner(req, res, ONLY_OWNER)) return;
    store.remove(String(req.params.id));
    res.json(await receipts.saved());
  });

  /* The school, with its link */
  const siteOf = (token: string | undefined): SiteRow | undefined => (token ? store.sites().find((s) => sameSecret(s.token, token)) : undefined);
  const guest = (req: Request, res: Response): SiteRow | null => {
    const s = siteOf(shareTokenFrom(req));
    if (!s) res.status(404).json({ error: NO_LINK });
    return s ?? null;
  };
  app.get('/api/pilot/desk', (req, res) => {
    const s = guest(req, res);
    if (s) res.json(deskOf(s));
  });
  app.post('/api/pilot/desk/agree', async (req, res) => {
    const found = guest(req, res);
    if (!found) return;
    await receipts.latest('pilot_sites', found.id);
    const s = store.site(found.id) ?? found, b = (req.body || {}) as Body, who = line(b.who, 80), role = line(b.role, 80);
    if (!s.open) return void res.status(409).json({ error: CLOSED });
    if (!who || !role) return void res.status(400).json({ error: 'Write your name and what you do at the school.' });
    if (b.informed !== true) return void res.status(400).json({ error: 'Students and parents must have been told before the first lesson.' });
    store.agree(s, { who, role });
    res.json({ desk: deskOf(store.site(s.id)!), ...(await receipts.saved()) });
  });
  app.post('/api/pilot/desk/compare', async (req, res) => {
    const found = guest(req, res);
    if (!found) return;
    await receipts.latest('pilot_sites', found.id);
    const s = store.site(found.id) ?? found, b = (req.body || {}) as Body, a = classIn(b.with), o = classIn(b.without);
    if (!s.open) return void res.status(409).json({ error: CLOSED });
    if (!s.agreed) return void res.status(409).json({ error: 'Agree to the plan first, on the page of the trial.' });
    if (!a || !o) return void res.status(400).json({ error: 'Each class needs at least 5 students and means from 0 to 100.' });
    store.setCompare(s, { with: a, without: o, sameTeacher: b.sameTeacher === true });
    res.json({ desk: deskOf(store.site(s.id)!), ...(await receipts.saved()) });
  });

  /* The lesson, from its classroom. `look`: what would be sent. */
  app.post('/api/rooms/:code/pilot-report', async (req, res) => {
    const code = String(req.params.code), room = roomManager.getRoom(code), b = (req.body || {}) as Body, now = Date.now();
    if (!isRoomTeacher(req, code)) return void res.status(403).json({ error: 'Only the teacher of this classroom can do this.' });
    const s = siteOf(typeof b.pilot === 'string' ? b.pilot : undefined);
    if (!s || !room) return void res.status(404).json({ error: NO_LINK });
    if (!s.open) return void res.status(409).json({ error: CLOSED });
    if (!s.agreed) return void res.status(409).json({ error: 'Agree to the plan first, on the page of the trial.' });
    const id = reportId(s.id, lessonOf(room, now)), numbers = numbersOf(room, (quiz) => Object.values(roomManager.getQuizSubmissions(code, quiz)), now);
    await receipts.latest('pilot_reports', id);
    const sent = store.reports(s.id).find((r) => r.id === id);
    if (b.look === true) return void res.json({ numbers, school: s.name, ...(sent ? { sent } : {}) });
    const lost = inside(b.lost, 0, 240), again = (['yes', 'changes', 'no'] as Again[]).find((x) => x === b.again);
    if (typeof b.stopped !== 'boolean' || lost === null || !again) return void res.status(400).json({ error: 'Answer the three questions first.' });
    const note = typeof b.note === 'string' ? b.note.trim().slice(0, MAX_SAY) : '';
    store.report(s.id, id, { ...numbers, stopped: b.stopped, lost: Math.round(lost), again, ...(note ? { note } : {}) });
    res.status(201).json(await receipts.saved());
  });
}
