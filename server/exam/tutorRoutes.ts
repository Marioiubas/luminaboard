/** Guided practice: one question at a time, two tries, and help that does not give the answer away. Nothing is kept here: the question goes with the student, sealed. */
import type { Express, NextFunction, Request, Response } from 'express';
import type { LibraryHit } from '../../shared/library';
import { MAX_ASK, type Hint, type Level, type Said, type TutorAnswer, type TutorQuestion } from '../../shared/exam/tutor';
import type { ExamAnswers, ItemMark } from '../../shared/exam/types';
import { AIKeyRejectedError } from '../ai/anthropicClient';
import { failAI } from '../ai/failure';
import { methodTalk } from '../ai/methodTalk';
import { fitsWords } from '../ai/modelCheck';
import { readExercise } from '../ai/readExercise';
import { tutorTalk } from '../ai/tutorTalk';
import type { Gate } from './allowed';
import { leaks } from './leaks';
import { EXAM_BANKS, examSections, hasSteps, makeStep, markPaper, type ExamPaperMade } from './paper';
import { seal, unseal } from './sealed';

interface Step { paper: ExamPaperMade; seen: string[]; tries: number; done: boolean; /** Of the last try. */ last: ExamAnswers }
const TRIES = 2;
/** Ids of what was asked lately. */
const SEEN = 24;
const LOST = 'This question can’t be opened any more. Ask for another one.';
/** Ours, so there is always something to do next. It says nothing about the question itself. */
const STOPPED: Record<string, string> = {
  truth: 'Lumina’s reply gave the answer away, so you don’t see it. Try this: take one statement and find the word that decides whether it holds. What does your book say about it?',
  choice: 'Lumina’s reply gave the answer away, so you don’t see it. Try this: say in your own words what the question asks. Which option can you rule out first, and why?',
  other: 'Lumina’s reply gave the answer away, so you don’t see it. Try this: write down what is given and what is asked. Which rule or definition connects them?',
};
const NO_READER = 'Lumina can’t read the exercise now. The check of the steps works without it.';
const NO_METHOD = 'Lumina can’t answer questions now. The method and the steps work without it.';
const NO_READING = 'Lumina can’t read the exercise now. You can still pick one from the list and write your own numbers in it.';
const open = (v: unknown): Step | null => unseal<Step>('tutor question v1', v);
const close = (s: Step): string => seal('tutor question v1', s);
const answersIn = (v: unknown): ExamAnswers => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as ExamAnswers;

/** A mark without what is right. */
export function hintOf(m: ItemMark, p: ExamPaperMade, answers: ExamAnswers): Hint {
  const kind = p.keys[m.id].key.k;
  const lines = m.lines && m.state !== 'blank' ? m.lines : undefined;
  return {
    id: m.id, state: m.state, ...(m.note ? { note: m.note } : {}), ...(m.tests ? { tests: m.tests } : {}),
    ...(m.slip && !leaks(m.slip, p, answers) ? { slip: m.slip } : {}),
    // Σωστό or Λάθος: to say which is wrong is to say the answer.
    ...(lines ? (kind === 'truth' ? { some: [lines.filter(Boolean).length, lines.length] as [number, number] } : { lines }) : {}),
    ...(m.accents ? { accents: m.accents } : {}),
  };
}

export function tutorRoutes(app: Express, { gate, aiLimit, passages }: { gate: Gate; aiLimit: (req: Request, res: Response, next: NextFunction) => void; /** From the files a teacher opened to the class. */ passages: (roomCode: string, about: string) => LibraryHit[] }): void {
  /** `guided`: there are questions here that the app marks by itself. */
  app.get('/api/tutor/subjects', (_req, res) => {
    res.json({ subjects: Object.keys(EXAM_BANKS).map((id) => ({ id, sections: examSections(id).map((s) => ({ ref: s.ref, questions: s.questions, guided: hasSteps(id, s.ref) })) })) });
  });

  app.post('/api/tutor/question', async (req, res) => {
    const b = (req.body || {}) as Record<string, unknown>;
    const subject = typeof b.subject === 'string' && Object.hasOwn(EXAM_BANKS, b.subject) ? b.subject : null;
    const level = ([0, 1, 2] as unknown[]).includes(b.level) ? (b.level as Level) : 0;
    const seen = open(b.after)?.seen ?? [];
    const made = subject && typeof b.ref === 'string' ? makeStep(subject, Number(b.seed), b.ref, level, seen, await gate.given(subject)) : null;
    if (!made) return void res.status(404).json({ error: 'There is no question here that the app can mark. Practise this section with a paper.' });
    const { from, ...paper } = made;
    const token = close({ paper, seen: [...seen.filter((x) => !from.includes(x)), ...from].slice(-SEEN), tries: 0, done: false, last: {} });
    res.json({ paper: paper.view, token } satisfies TutorQuestion);
  });

  app.post('/api/tutor/answer', (req, res) => {
    const b = (req.body || {}) as Record<string, unknown>, s = open(b.token);
    if (!s || s.done) return void res.status(410).json({ error: LOST });
    const answers = answersIn(b.answers), giveUp = b.show === true;
    const { marks } = markPaper(s.paper, answers);
    if (!giveUp && marks.every((m) => m.state === 'blank')) return void res.status(400).json({ error: 'Write an answer first.' });
    const right = marks.every((m) => m.state === 'right');
    // What the app can't read is not a mistake.
    const unread = !giveUp && marks.some((m) => m.note === 'unread');
    const tries = s.tries + (unread || giveUp ? 0 : 1);
    if (!unread && (right || giveUp || tries >= TRIES)) return void res.json({ done: true, token: close({ ...s, tries, done: true, last: answers }), marks, right: right && !giveUp && tries === 1 } satisfies TutorAnswer);
    res.json({ done: false, token: close({ ...s, tries, last: answers }), hints: marks.map((m) => hintOf(m, s.paper, answers)), ...(unread ? { unread: true as const } : {}) } satisfies TutorAnswer);
  });

  app.post('/api/tutor/talk', aiLimit, async (req, res) => {
    const b = (req.body || {}) as Record<string, unknown>, s = open(b.token);
    if (!s) return void res.status(410).json({ error: LOST });
    const ask = typeof b.ask === 'string' ? b.ask.trim().slice(0, MAX_ASK) : '';
    if (!ask) return void res.status(400).json({ error: 'Write your question first.' });
    const said = (Array.isArray(b.said) ? b.said : []).filter((x): x is Said => (x?.who === 'me' || x?.who === 'tutor') && typeof x.text === 'string').slice(-6).map((x) => ({ who: x.who, text: x.text.slice(0, 1800) }));
    const tried = s.tries > 0 || s.done;
    const q = s.paper.view.questions[0];
    const gone = new AbortController();
    res.on('close', () => { if (!res.writableFinished) gone.abort(); });
    try {
      const r = await tutorTalk({
        paper: s.paper, answers: { ...answersIn(b.answers), ...(s.done ? s.last : {}) }, marks: tried ? markPaper(s.paper, s.last).marks : null, done: s.done, said, ask,
        passages: typeof b.room === 'string' && b.room ? passages(b.room.trim().toUpperCase(), `${q.items[0].ask} ${ask}`) : [],
      }, gone.signal);
      if (!r) return void res.status(503).json({ error: 'Lumina can’t answer questions now. The exercises, the hints and the solutions work without it.' });
      if (!r.reply) return void res.status(409).json({ error: STOPPED[q.items[0].kind] ?? STOPPED.other });
      res.json({ reply: r.reply });
    } catch (err) {
      if (gone.signal.aborted) return;
      if (err instanceof AIKeyRejectedError) return void res.status(503).json({ error: 'Lumina can’t answer questions now. The exercises, the hints and the solutions work without it.' });
      failAI(res, 'tutor', err);
    }
  });

  /** A question about one step of the function study. The step is worked out here again, not taken from the browser. */
  app.post('/api/lab/method', aiLimit, async (req, res) => {
    const b = (req.body || {}) as Record<string, unknown>;
    const ask = typeof b.ask === 'string' ? b.ask.trim().slice(0, MAX_ASK) : '';
    if (!ask) return void res.status(400).json({ error: 'Write your question first.' });
    const step = Number(b.step);
    if (!Number.isInteger(step) || step < 0 || step > 20) return void res.status(400).json({ error: 'That step is not there any more.' });
    const gone = new AbortController();
    res.on('close', () => { if (!res.writableFinished) gone.abort(); });
    try {
      const r = await methodTalk({ settings: b.settings, step, ask, trying: b.trying === true, lang: b.lang === 'en' ? 'en' : 'el' }, gone.signal);
      if ('reply' in r) return void res.json({ reply: r.reply });
      if (r.problem === 'step') return void res.status(400).json({ error: 'That step is not there any more.' });
      if (r.problem === 'told') return void res.status(409).json({ error: 'Lumina’s reply gave the answer away, so you don’t see it. The method of the step is above.' });
      res.status(503).json({ error: NO_METHOD });
    } catch (err) {
      if (gone.signal.aborted) return;
      if (err instanceof AIKeyRejectedError) return void res.status(503).json({ error: NO_METHOD });
      failAI(res, 'method', err);
    }
  });

  /** An exercise a teacher pastes, carried into an experiment: matched by the AI, written again and solved by the app. */
  app.post('/api/lab/read-exercise', aiLimit, async (req, res) => {
    const b = (req.body || {}) as Record<string, unknown>;
    const text = typeof b.text === 'string' ? b.text.trim() : '';
    if (text.length < 10) return void res.status(400).json({ error: 'Paste the text of the exercise first.' });
    if (text.length > 1500) return void res.status(400).json({ error: 'Paste one exercise at a time.' });
    const lab = typeof b.lab === 'string' ? b.lab.slice(0, 40) : '';
    const spec = (b.state as Record<string, unknown> | undefined)?.spec;
    const gone = new AbortController();
    res.on('close', () => { if (!res.writableFinished) gone.abort(); });
    try {
      const r = await readExercise({ lab, text, state: typeof spec === 'string' && spec.length < 20_000 ? { spec } : {}, lang: b.lang === 'en' ? 'en' : 'el' }, gone.signal);
      if (!('problem' in r)) return void ('say' in r ? res.status(422).json({ error: r.say }) : res.json(r));
      if (r.problem === 'none') return void res.status(422).json({ error: 'This experiment cannot work out that exercise. It has to ask for something the experiment shows, with nothing extra.' });
      res.status(503).json({ error: NO_READING });
    } catch (err) {
      if (gone.signal.aborted) return;
      if (err instanceof AIKeyRejectedError) return void res.status(503).json({ error: NO_READING });
      failAI(res, 'read-exercise', err);
    }
  });

  /** A second look at what the step checker cannot prove. Nothing of it is kept. */
  app.post('/api/tutor/fit', aiLimit, async (req, res) => {
    const b = (req.body || {}) as Record<string, unknown>;
    const lines = (typeof b.text === 'string' ? b.text : '').trimEnd().split('\n').map((l) => l.trim());
    if (lines.filter(Boolean).length < 2) return void res.status(400).json({ error: 'Write the exercise first, then your solution under it.' });
    if (lines.length > 40 || lines.join('\n').length > 4000) return void res.status(400).json({ error: 'That is too long. Send one exercise at a time.' });
    const gone = new AbortController();
    res.on('close', () => { if (!res.writableFinished) gone.abort(); });
    try {
      const r = await fitsWords(lines, gone.signal);
      if (!r) return void res.status(503).json({ error: NO_READER });
      res.json(r);
    } catch (err) {
      if (gone.signal.aborted) return;
      if (err instanceof AIKeyRejectedError) return void res.status(503).json({ error: NO_READER });
      failAI(res, 'fit', err);
    }
  });
}
