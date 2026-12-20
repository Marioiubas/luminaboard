import crypto from 'node:crypto';
import { QuizArtifact, QuizQuestion } from '../../shared/types';
import { runConfiguredJsonAI } from './providerRunner';

/**
 * Spoken quick test: a short multiple-choice check built only from what was taught in this lesson
 * (the teacher's words, the live notes and the slide on screen). Uses the fast model.
 */

export interface QuickTestRequest {
  /** What the teacher said this lesson, oldest first. */
  transcript: string;
  /** The live notes as plain text. */
  notes: string;
  /** Text on the slide on screen. */
  slideText: string;
  topic?: string;
  questionCount: number;
  subject?: string;
  roomTitle?: string;
}

export const QUICK_TEST_SYSTEM_PROMPT = `You write quick check-for-understanding quizzes for a teacher, live in class.
Use ONLY the lesson material given (what the teacher said, the lesson notes, the slide). Never test facts that were not taught.

Rules:
- Exactly the number of questions asked for. Multiple choice, 4 options each, one correct.
- Mix recall and understanding (why / what happens if / which example fits). No trick questions.
- Questions under 25 words, options under 12 words, all options similar in length and plausible.
- Never use "all of the above" or "none of the above".
- explanation: one sentence saying why the answer is right, using the lesson's wording.
- If a topic is given, focus on it; otherwise cover the most important ideas of the lesson.
- Write in the language the teacher used.
- title: short, like "Quick test: Photosynthesis".

Reply with JSON only:
{"title": "...", "questions": [{"prompt": "...", "options": ["...","...","...","..."], "correctIndex": 0, "explanation": "..."}]}`;

const id = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;

/** Moves each correct answer to a random position so it isn't always "A". */
export function shuffleOptions(q: QuizQuestion, rand: () => number = Math.random): QuizQuestion {
  const order = q.options.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return { ...q, options: order.map((i) => q.options[i]), correctIndex: order.indexOf(q.correctIndex) };
}

export function sanitizeQuickTest(raw: unknown, count: number): { title: string; questions: QuizQuestion[] } {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const list = Array.isArray(src.questions) ? src.questions : [];
  const questions: QuizQuestion[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const q = item as Record<string, unknown>;
    const prompt = typeof q.prompt === 'string' ? q.prompt.trim().slice(0, 300) : '';
    const options = Array.isArray(q.options)
      ? q.options.map((o) => String(o ?? '').trim().slice(0, 160)).filter(Boolean)
      : [];
    const correct = Number(q.correctIndex);
    if (!prompt || options.length < 2 || new Set(options).size !== options.length) continue;
    if (!Number.isInteger(correct) || correct < 0 || correct >= options.length) continue;
    questions.push({
      id: id('q'),
      prompt,
      type: 'mcq',
      options: options.slice(0, 5),
      correctIndex: correct,
      explanation: typeof q.explanation === 'string' ? q.explanation.trim().slice(0, 300) : '',
    });
    if (questions.length >= count) break;
  }
  const title = typeof src.title === 'string' && src.title.trim() ? src.title.trim().slice(0, 90) : 'Quick test';
  return { title, questions };
}

const STOP = new Set(
  'about above after again against because before being below between could does doing during each further having here into itself just more most other ought same should some such than that their them then there these they this those through under until very were what when where which while whom with would your yours also only like will been from have many much happens happen takes take place mostly usually always never often called means using used makes make another things thing really every because'.split(
    ' '
  )
);

/**
 * Without an AI key: fill-in-the-blank questions made from the teacher's own notes.
 * Each blank is a key word from a note; the wrong options are key words from other notes.
 */
export function offlineQuickTest(notes: string[], count: number, rand: () => number = Math.random): QuizQuestion[] {
  const keyWord = (sentence: string) => {
    const words = sentence.match(/[\p{L}][\p{L}'-]{4,}/gu) || [];
    const candidates = words.filter((w) => !STOP.has(w.toLowerCase()));
    return candidates.sort((a, b) => b.length - a.length)[0];
  };
  const picked = notes
    .map((n) => n.trim())
    .filter((n) => n.split(/\s+/).length >= 5)
    .map((n) => ({ sentence: n, word: keyWord(n) }))
    .filter((x): x is { sentence: string; word: string } => Boolean(x.word));
  const pool = [...new Set(picked.map((p) => p.word.toLowerCase()))];
  if (pool.length < 4) return [];

  const out: QuizQuestion[] = [];
  for (const { sentence, word } of picked) {
    const others = pool.filter((w) => w !== word.toLowerCase());
    const distractors: string[] = [];
    while (distractors.length < 3 && others.length) {
      distractors.push(others.splice(Math.floor(rand() * others.length), 1)[0]);
    }
    if (distractors.length < 3) continue;
    const blanked = sentence.replace(new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`), '_____');
    out.push(
      shuffleOptions(
        {
          id: id('q'),
          prompt: `Fill in the blank: ${blanked}`,
          type: 'mcq',
          options: [word.toLowerCase(), ...distractors],
          correctIndex: 0,
          explanation: sentence,
        },
        rand
      )
    );
    if (out.length >= count) break;
  }
  return out;
}

export async function generateQuickTest(req: QuickTestRequest): Promise<QuizArtifact> {
  const count = Math.max(1, Math.min(15, Math.round(req.questionCount || 5)));
  const material = [
    req.notes ? `LESSON NOTES:\n${req.notes}` : '',
    req.slideText ? `ON THE SLIDE:\n${req.slideText}` : '',
    req.transcript ? `WHAT THE TEACHER SAID:\n${req.transcript}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
  if (!material.trim()) throw new Error('Nothing has been taught yet. Teach for a bit, then ask for a quick test.');

  const userPrompt = [
    req.subject ? `Subject: ${req.subject}` : '',
    req.roomTitle ? `Class: ${req.roomTitle}` : '',
    req.topic ? `Focus on: ${req.topic}` : '',
    `Questions: ${count}`,
    '',
    material,
  ]
    .filter((l, i) => l || i > 3)
    .join('\n');

  const ai = await runConfiguredJsonAI({
    systemPrompt: QUICK_TEST_SYSTEM_PROMPT,
    userPrompt,
    maxTokens: 400 + count * 220,
    fast: true,
    timeoutMs: 25000,
  });

  let title: string;
  let questions: QuizQuestion[];
  let providerUsed: string;
  if (ai) {
    const parsed = sanitizeQuickTest(ai.raw, count);
    title = parsed.title;
    questions = parsed.questions.map((q) => shuffleOptions(q));
    providerUsed = ai.providerUsed;
  } else {
    const noteLines = req.notes
      .split('\n')
      .map((l) => l.replace(/^[-•]\s*/, '').trim())
      .filter(Boolean);
    questions = offlineQuickTest(noteLines, count);
    title = req.topic ? `Quick test: ${req.topic}` : 'Quick test';
    providerUsed = 'Offline (from your notes)';
    if (questions.length === 0) {
      throw new Error('Quick tests need an AI key, or more lesson notes to build questions from.');
    }
  }
  if (questions.length === 0) throw new Error('The AI did not return usable questions. Try again.');

  return {
    id: id('quiz'),
    kind: 'quiz',
    title,
    createdAt: Date.now(),
    providerUsed,
    liveOnStudents: false,
    sourceSummary: req.topic ? `Quick test on ${req.topic}, from this lesson.` : 'Quick test from this lesson.',
    questions,
    revealed: false,
  };
}
