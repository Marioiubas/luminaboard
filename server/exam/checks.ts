/** Before and after for a class: what its teacher sees of the checks of a course. */
import type { Express, Request } from 'express';
import { placeName, examPlace } from '../../shared/exam/places';
import { finalMark } from '../../shared/exam/marking';
import { checkChange, type ClassCheck } from '../../shared/learning/check';
import type { RoomState } from '../../shared/types';
import type { Roster } from '../students';
import type { Gate } from './allowed';
import type { ClassExams, PaperRow, SheetRow } from './classStore';
import { EXAM_BANKS, chapterRefs, examSections, hasPair, makePair } from './paper';

export type Written = { paper: PaperRow; sheets: SheetRow[] };

/** `papers`: every paper of the checks of a course. */
export function checksFrom(papers: Written[], roster: Roster, rooms: Array<{ code: string; title: string }>): ClassCheck[] {
  const room = (code: string) => rooms.find((r) => r.code === code) ?? { code, title: '' };
  const byCheck = new Map<string, Written[]>();
  for (const w of papers) byCheck.set(w.paper.check!.id, [...(byCheck.get(w.paper.check!.id) ?? []), w]);
  return [...byCheck].flatMap(([id, all]) => {
    const of = (round: 1 | 2) => all.filter((w) => w.paper.check!.round === round).sort((a, b) => a.paper.check!.version - b.paper.check!.version);
    // Without its first round there is nothing to compare with.
    if (!of(1).length) return [];
    const { about, subjectId } = of(1)[0].paper.check!;
    const share = ({ paper: p }: Written, s: SheetRow) => { const f = finalMark(s.markings, p.made.view.marks, p.markers); return s.handedAt && f.state === 'done' ? f.mark! / 20 : null; };
    const sheets = (round: 1 | 2) => of(round).flatMap((w) => w.sheets.map((s) => ({ s, version: w.paper.check!.version, who: roster.who(s.studentId, s.name, room(w.paper.roomCode)), share: share(w, s) }))).filter((x) => x.who);
    const rounds = ([1, 2] as const).flatMap((round) => {
      const w = of(round);
      if (!w.length) return [];
      const p = w[0].paper, own = w.flatMap((x) => x.sheets), handed = own.filter((s) => s.handedAt);
      return [{ round, roomCode: p.roomCode, at: p.createdAt, open: w.some((x) => x.paper.open), released: w.every((x) => x.paper.released), link: { id: p.id, token: p.shareToken }, papers: w.map((x) => x.paper.id), started: own.length, handed: handed.length, waiting: w.reduce((n, x) => n + x.sheets.filter((s) => s.handedAt && share(x, s) === null).length, 0) }];
    });
    const first = sheets(1).filter((x) => x.share !== null), second = sheets(2).filter((x) => x.share !== null);
    const used = new Set<string>(), pairs: ClassCheck['pairs'] = [], onlyAfter: string[] = [];
    // Who somebody was is known from the sheet itself first: names may be gone by now.
    for (const b of second) {
      const a = first.find((x) => x.s.id === b.s.before) ?? first.find((x) => !used.has(x.s.id) && x.who!.key === b.who!.key);
      if (!a || used.has(a.s.id) || a.version === b.version) { onlyAfter.push(b.who!.label); continue; }
      used.add(a.s.id);
      pairs.push({ key: b.s.id, student: b.who!.label, first: a.version, before: a.share!, after: b.share! });
    }
    return [{
      id, about, subjectId, title: of(1)[0].paper.title, rounds, change: checkChange(pairs),
      pairs: pairs.sort((x, y) => x.student.localeCompare(y.student, 'el')),
      onlyBefore: rounds.length > 1 ? first.filter((x) => !used.has(x.s.id)).map((x) => x.who!.label) : [], onlyAfter,
    }];
  }).sort((a, b) => Math.max(...b.rounds.map((r) => r.at)) - Math.max(...a.rounds.map((r) => r.at)));
}

/** For Lumina, when the teacher asks how the class is doing. */
export function describeChecks(checks: ClassCheck[]): string {
  const of100 = (v: number) => Math.round(v * 100);
  const lines = checks.flatMap(({ about, change: c, rounds }) => {
    if (rounds.length < 2) return [`${about}: only the test before the teaching has been given.`];
    if (!c) return [`${about}: nobody has written both tests yet.`];
    const said = { up: 'the class got better', down: 'the class did worse', unclear: 'no clear change, chance alone could give this', few: 'too few students to say' }[c.verdict];
    return [`${about}: mean ${of100(c.before)} before and ${of100(c.after)} after, out of 100, ${c.n} students${c.low === undefined ? '' : `, true change most likely ${of100(c.low)} to ${of100(c.high!)} points`}: ${said}.`];
  });
  return lines.length ? `Tests before and after the teaching (they show whether the class changed, not why):\n${lines.slice(0, 6).join('\n')}` : '';
}

interface Deps {
  store: ClassExams;
  gate: Gate;
  isRoomTeacher: (req: Request, code: string | undefined | null) => boolean;
  /** The lessons of the same course and owner; the «after» may be given in a later one. */
  course: (code: string) => { rooms: RoomState[]; roster: Roster } | null;
}
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const SAVED = { safe: true } as const;
const LITTLE = 'There are not enough questions here that the app can mark by itself. Choose a chapter or another section.';

export function checkRoutes(app: Express, { store, gate, isRoomTeacher, course }: Deps): void {
  /** What a check can be about: whole chapters, and the sections with enough questions. */
  const known = new Map<string, unknown>();
  app.get('/api/exam/pairs', (req, res) => {
    const subject = req.query.subject;
    if (typeof subject !== 'string' || !Object.hasOwn(EXAM_BANKS, subject)) return void res.status(404).json({ error: 'There is no such paper.' });
    if (!known.has(subject)) {
      const all = examSections(subject);
      const chapters = [...new Map(all.map((s) => [`${s.bookId}|${s.chapterTitle}`, s])).values()].flatMap((s) => { const refs = chapterRefs(subject, s.ref); return refs.length > 1 && hasPair(subject, refs) ? [{ ref: s.ref, title: s.chapterTitle, sections: refs.length }] : []; });
      known.set(subject, { chapters, sections: all.filter((s) => hasPair(subject, [s.ref])).map((s) => ({ ref: s.ref, title: placeName(s) })) });
    }
    res.json(known.get(subject));
  });

  const code = (req: Request) => String(req.params.code ?? '').trim().toUpperCase();
  const papers = async (at: string) => { const c = course(at); return c && { ...c, all: await store.checkPapers(c.rooms.map((r) => r.code)) }; };
  const shown = async (at: string) => { const c = await papers(at); return c ? checksFrom(c.all, c.roster, c.rooms) : []; };
  app.use('/api/rooms/:code/checks', (req, res, next) => (isRoomTeacher(req, code(req)) ? next() : void res.status(403).json({ error: 'Only the teacher of this classroom can see this.' })));
  app.get('/api/rooms/:code/checks', async (req, res) => void res.json({ checks: await shown(code(req)) }));
  app.post('/api/rooms/:code/checks', async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const subject = typeof body.subject === 'string' && Object.hasOwn(EXAM_BANKS, body.subject) ? body.subject : null;
    const place = subject && typeof body.ref === 'string' ? examPlace(subject, body.ref) : null;
    if (!subject || !place) return void res.status(404).json({ error: 'There is no such paper.' });
    const refs = body.whole === true ? chapterRefs(subject, place.ref) : [place.ref];
    const allowed = await gate.given(subject), seed = Number(body.seed);
    const pair = makePair(subject, seed, refs, allowed) ?? makePair(subject, seed + 1, refs, allowed) ?? makePair(subject, seed + 2, refs, allowed);
    if (!pair) return void res.status(409).json({ error: LITTLE });
    const about = body.whole === true ? place.chapterTitle : placeName(place);
    if (!(await store.addCheck(code(req), pair, { title: text(body.title, 120) || about, about, refs }))) return void res.status(409).json({ error: 'This classroom has too many papers. Delete one first.' });
    res.status(201).json({ checks: await shown(code(req)), ...SAVED });
  });
  const one = async (req: Request) => { const c = await papers(code(req)); return (c?.all ?? []).filter((w) => w.paper.check!.id === req.params.id).map((w) => w.paper); };
  const GONE = 'This check is no longer here.';
  app.post('/api/rooms/:code/checks/:id/after', async (req, res) => {
    const first = (await one(req)).filter((p) => p.check!.round === 1);
    if (first.length !== 2) return void res.status(404).json({ error: GONE });
    if (!(await store.addAfter(code(req), first))) return void res.status(409).json({ error: 'This classroom has too many papers. Delete one first.' });
    res.status(201).json({ checks: await shown(code(req)), ...SAVED });
  });
  app.patch('/api/rooms/:code/checks/:id', async (req, res) => {
    const all = await one(req), body = (req.body || {}) as Record<string, unknown>;
    const last = Math.max(0, ...all.map((p) => p.check!.round));
    if (!all.length) return void res.status(404).json({ error: GONE });
    // The answers of the first round are the questions of the second for half the class.
    if (body.released === true && last < 2) return void res.status(409).json({ error: 'Give the results after the second time: each student then writes what a classmate wrote first.' });
    for (const p of all) {
      if (typeof body.released === 'boolean') await store.update(p.id, { released: body.released });
      if (typeof body.open === 'boolean' && p.check!.round === last) await store.update(p.id, { open: body.open });
    }
    res.json({ checks: await shown(code(req)), ...SAVED });
  });
  app.delete('/api/rooms/:code/checks/:id', async (req, res) => {
    await store.dropCheck(await one(req));
    res.json({ checks: await shown(code(req)), ...SAVED });
  });
}
