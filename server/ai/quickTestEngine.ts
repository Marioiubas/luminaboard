import { NothingUsable } from './errors';
import crypto from 'node:crypto';
import { QuizArtifact, QuizQuestion } from '../../shared/types';
import { currentAIContext, runWithAIContext } from '../aiContext';
import { lessonTitle, type LessonChapter } from '../../shared/books/types';
import { fields, list, text, whole } from './jsonSchema';
import { runConfiguredJsonAI } from './providerRunner';
import { readChoices, readPrompt } from './quizItems';
import { languageName } from '../prompts/language';
import { QUICK_TEST_PROMPT } from '../prompts/liveLesson';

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

export const QUICK_TEST_SYSTEM_PROMPT = QUICK_TEST_PROMPT;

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
    const prompt = readPrompt(q, 300);
    const choices = readChoices(q, 5);
    if (!prompt || !choices) continue;
    questions.push({
      id: id('q'),
      prompt,
      type: 'mcq',
      options: choices.options.map((o) => o.slice(0, 160)),
      correctIndex: choices.correctIndex,
      explanation: typeof q.explanation === 'string' ? q.explanation.trim().slice(0, 300) : '',
      ...(typeof q.topic === 'string' && q.topic.trim() ? { topic: q.topic.trim().slice(0, 60) } : {}),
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
          prompt: `${currentAIContext()?.language === 'el' ? 'Συμπληρώστε το κενό' : 'Fill in the blank'}: ${blanked}`,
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

/**
 * «κουίζ στα αγγλικά», "a quiz on photosynthesis in English": the language to write in, and what is
 * left as the topic. In a class about that language the words are the topic after all.
 */
export function quizLanguage(topic: string | undefined, subject = ''): { topic?: string; language?: 'el' | 'en' } {
  const said = topic?.trim();
  if (!said) return {};
  const m = said.match(/^(?:(.*?)[\s,]+)??(?:(?:στα|στην|in|into)\s+)?(αγγλικ[άα]|ελληνικ[άα]|english|greek)$/i);
  if (!m) return { topic: said };
  const language = /^(αγγλ|engl)/i.test(m[2]) ? 'en' : 'el';
  const rest = m[1]?.trim();
  // "Business English" is a topic; "forces in English" is not.
  if (rest && !/(?:^|\s)(?:στα|στην|in|into)\s+\S+$/i.test(said)) return { topic: said };
  if ((language === 'en' ? /αγγλικ|english/i : /ελληνικ|greek/i).test(subject)) return { topic: said };
  return { topic: rest || undefined, language };
}

const questionCount = (req: QuickTestRequest) => Math.max(1, Math.min(15, Math.round(req.questionCount || 5)));

/**
 * What the AI is asked. Before anything has been taught, a topic the teacher named or the chapter
 * the lesson is about is enough: «κάνε ένα τεστ για τον νόμο του Ohm» at the start of the hour.
 */
export function quickTestPrompt(req: QuickTestRequest & { writeIn?: 'el' | 'en' }, lesson?: LessonChapter | null): { prompt: string; taught: boolean; about?: string } {
  const material = [
    req.notes ? `LESSON NOTES:\n${req.notes}` : '',
    req.slideText ? `ON THE SLIDE:\n${req.slideText}` : '',
    req.transcript ? `WHAT THE TEACHER SAID:\n${req.transcript}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
  const taught = Boolean(material.trim());
  const about = req.topic?.trim() || (!taught && lesson ? lessonTitle(lesson) : undefined);
  if (!taught && !about) throw new Error('Nothing has been taught yet. Teach for a bit, then ask for a quick test.');

  const prompt = [
    req.subject ? `Subject: ${req.subject}` : '',
    req.roomTitle ? `Class: ${req.roomTitle}` : '',
    about ? `Focus on: ${about}` : '',
    `Questions: ${questionCount(req)}`,
    '',
    taught ? material : 'NO LESSON MATERIAL YET: nothing has been said or written. Test the topic above from standard school knowledge.',
    // The class, its book and its notes are in the other language: said last, so that wins.
    req.writeIn ? `\nThe teacher asked for this test in ${languageName(req.writeIn)}. Write everything in ${languageName(req.writeIn)}: title, questions, every option and explanation. Translate terms that are in another language above.` : '',
  ]
    .filter((l, i) => l || i > 3)
    .join('\n');
  return { prompt, taught, about };
}

export async function generateQuickTest(asked: QuickTestRequest): Promise<QuizArtifact> {
  const ctx = currentAIContext();
  const { topic, language } = quizLanguage(asked.topic, asked.subject);
  const req = { ...asked, topic };
  if (ctx && language && language !== ctx.language) return runWithAIContext({ ...ctx, language }, () => writeQuickTest({ ...req, writeIn: language }));
  return writeQuickTest(req);
}

async function writeQuickTest(req: QuickTestRequest & { writeIn?: 'el' | 'en' }): Promise<QuizArtifact> {
  const count = questionCount(req);
  const { prompt: userPrompt, taught, about } = quickTestPrompt(req, currentAIContext()?.lesson);

  const ai = await runConfiguredJsonAI({
    systemPrompt: QUICK_TEST_SYSTEM_PROMPT,
    userPrompt,
    schema: fields({ title: text(), questions: list(fields({ prompt: text(), topic: text(), options: list(text()), correctIndex: whole, explanation: text() })) }),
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
    const el = currentAIContext()?.language === 'el';
    title = req.topic ? `${el ? 'Γρήγορο τεστ' : 'Quick test'}: ${req.topic}` : el ? 'Γρήγορο τεστ' : 'Quick test';
    providerUsed = el ? 'Χωρίς σύνδεση (από τις σημειώσεις σας)' : 'Offline (from your notes)';
    if (questions.length === 0) {
      throw new Error('Quick tests need an AI key, or more lesson notes to build questions from.');
    }
  }
  if (questions.length === 0) throw new NothingUsable('The AI did not return usable questions. Try again.');

  return {
    id: id('quiz'),
    kind: 'quiz',
    title,
    createdAt: Date.now(),
    providerUsed,
    liveOnStudents: false,
    sourceSummary:
      currentAIContext()?.language === 'el'
        ? about
          ? `Γρήγορο τεστ για «${about}»${taught ? ', από αυτό το μάθημα' : ''}.`
          : 'Γρήγορο τεστ από αυτό το μάθημα.'
        : about
          ? `Quick test on ${about}${taught ? ', from this lesson' : ''}.`
          : 'Quick test from this lesson.',
    questions,
    revealed: false,
  };
}
