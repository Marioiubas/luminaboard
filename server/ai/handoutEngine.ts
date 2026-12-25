import { NothingUsable } from './errors';
import { CannotUse } from '../requestErrors';
import crypto from 'node:crypto';
import {
  HandoutKeyTerm,
  HandoutPracticeItem,
  HandoutRequest,
  HandoutSection,
  LessonHandout,
} from '../../shared/types';
import { fields, list, text } from './jsonSchema';
import { ownWords } from '../aiContext';
import { runConfiguredJsonAI } from './providerRunner';

const FORM = fields({
  title: text(),
  overview: text(),
  sections: list(fields({ heading: text(), points: list(text()), formulas: list(text()) })),
  keyTerms: list(fields({ term: text(), definition: text() })),
  practice: list(fields({ question: text(), answer: text() })),
  takeaways: list(text()),
});

const LEVEL_LABEL: Record<string, string> = {
  middle: 'middle school (ages 11-14)',
  high_ap: 'high school / AP',
  university: 'university',
};

function makeId(): string {
  return `hnd-${crypto.randomUUID().slice(0, 8)}`;
}

function stripMathDelimiters(latex: string): string {
  return latex
    .trim()
    .replace(/^\$\$|\$\$$/g, '')
    .replace(/^\$|\$$/g, '')
    .replace(/^\\\[|\\\]$/g, '')
    .trim();
}

const clean = (value: unknown, max: number) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

function buildSystemPrompt(req: HandoutRequest): string {
  const level = req.gradeLevel && LEVEL_LABEL[req.gradeLevel] ? `Write for ${LEVEL_LABEL[req.gradeLevel]} students.` : '';
  return `You are LuminaBoard's handout writer. Turn a lesson's whiteboard slides into a clear 1-2 page take-home handout students can revise from.
${level}
Return ONLY one JSON object, no markdown fences, matching:
{
  "title": "handout title (max 70 characters)",
  "overview": "2-3 sentences: what the lesson covered and why it matters",
  "sections": [{ "heading": "string", "points": ["string"], "formulas": ["LaTeX"] }],
  "keyTerms": [{ "term": "string", "definition": "one sentence" }],
  "practice": [{ "question": "string", "answer": "short worked answer" }],
  "takeaways": ["3 one-sentence things to remember"]
}
Rules:
- Base everything on the slides (typed text, sticky notes, formulas, and the attached slide images if any). Follow the lesson order.
- Fix obvious slips on the board and add only brief explanation needed to make the notes make sense on their own.
- 2-6 sections; merge very small slides. 2-5 points per section, each a complete sentence of at most 220 characters.
- "formulas" hold ONLY KaTeX-compatible LaTeX without $ delimiters. Outside formulas write maths in plain inline notation (e.g. v = u + at).
- 3-8 key terms.
- ${req.includePractice === false ? 'Return "practice" as an empty array.' : '3-5 practice questions of rising difficulty, each with a short worked answer.'}
- Be accurate. If part of the board is unreadable, leave it out rather than guess.`;
}

function buildUserPrompt(req: HandoutRequest): string {
  const lines: string[] = [`Lesson: ${req.roomTitle || 'Classroom lesson'}`, `Subject: ${req.subject || 'General'}`];
  if (req.focus?.trim()) lines.push(`Teacher's note for this handout: ${req.focus.trim()}`);
  req.pages.forEach((page, i) => {
    const body: string[] = [];
    if (page.texts.length) body.push(page.texts.map((t) => `- ${t.replace(/\s*\n\s*/g, ' / ')}`).join('\n'));
    if (page.formulas.length) body.push(`Formulas: ${page.formulas.join(' ; ')}`);
    lines.push(`Slide ${i + 1}: ${page.title}\n${body.join('\n') || '(handwriting or drawings only — see the image)'}`);
  });
  if (req.imageBase64) {
    lines.push('An image with thumbnails of the slides (in order, left to right, top to bottom) is attached. Read handwriting and diagrams from it.');
  }
  return lines.join('\n\n');
}

function normalizeHandout(raw: Record<string, unknown>, req: HandoutRequest, providerUsed: string): LessonHandout {
  const sections: HandoutSection[] = (Array.isArray(raw.sections) ? raw.sections : [])
    .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
    .slice(0, 8)
    .map((s, i) => ({
      heading: clean(s.heading, 90) || `${ownWords('Part')} ${i + 1}`,
      points: (Array.isArray(s.points) ? s.points : []).map((p) => clean(p, 320)).filter(Boolean).slice(0, 7),
      formulas: (Array.isArray(s.formulas) ? s.formulas : [])
        .map((f) => stripMathDelimiters(String(f ?? '')).slice(0, 300))
        .filter(Boolean)
        .slice(0, 4),
    }))
    .filter((s) => s.points.length > 0 || s.formulas.length > 0);

  if (sections.length === 0) {
    throw new NothingUsable('The AI did not return any handout content. Try again, or add more to the board first.');
  }

  const keyTerms: HandoutKeyTerm[] = (Array.isArray(raw.keyTerms) ? raw.keyTerms : [])
    .filter((k): k is Record<string, unknown> => Boolean(k && typeof k === 'object'))
    .map((k) => ({ term: clean(k.term, 60), definition: clean(k.definition, 260) }))
    .filter((k) => k.term && k.definition)
    .slice(0, 10);

  const practice: HandoutPracticeItem[] =
    req.includePractice === false
      ? []
      : (Array.isArray(raw.practice) ? raw.practice : [])
          .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
          .map((p) => ({ question: clean(p.question, 320), answer: clean(p.answer, 400) }))
          .filter((p) => p.question)
          .slice(0, 6);

  return {
    id: makeId(),
    title: clean(raw.title, 90) || req.roomTitle || ownWords('Lesson handout'),
    overview: clean(raw.overview, 600),
    sections,
    keyTerms,
    practice,
    takeaways: (Array.isArray(raw.takeaways) ? raw.takeaways : []).map((t) => clean(t, 220)).filter(Boolean).slice(0, 5),
    providerUsed,
    createdAt: Date.now(),
  };
}

// ---------------------------------------------------------------------------
// Offline handout: organise what is typed on the board, no rewriting
// ---------------------------------------------------------------------------

const DEFINITION_RE = /^([\p{L}][\p{L}\p{N} '’()-]{1,40}?)\s*(?::|—|–| - | = | means | is defined as )\s*(.{6,})$/u;

function splitIntoPoints(text: string): string[] {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const listLike = lines.length > 1 && lines.filter((l) => /^([-•*·]|\d+[.)])\s+/.test(l)).length >= lines.length / 2;
  if (listLike) return lines.map((l) => l.replace(/^([-•*·]|\d+[.)])\s+/, ''));
  return [lines.join(' ')];
}

export function buildOfflineHandout(req: HandoutRequest): LessonHandout {
  const keyTerms: HandoutKeyTerm[] = [];
  const questions: string[] = [];
  const seen = new Set<string>();

  const sections: HandoutSection[] = req.pages
    .map((page, i) => {
      const points: string[] = [];
      for (const text of page.texts) {
        for (const point of splitIntoPoints(text)) {
          const p = clean(point, 320);
          const key = p.toLowerCase();
          if (p.length < 2 || seen.has(key)) continue;
          seen.add(key);
          if (/\?\s*$/.test(p)) {
            questions.push(p);
            continue;
          }
          const def = p.match(DEFINITION_RE);
          if (def && !/[=+^/\d]/.test(def[1]) && !def[2].includes(';') && def[2].length <= 220 && keyTerms.length < 8) {
            keyTerms.push({ term: def[1].trim(), definition: def[2].trim() });
          }
          points.push(p);
        }
      }
      return {
        heading: clean(page.title, 90) || `Slide ${i + 1}`,
        points: points.slice(0, 14),
        formulas: page.formulas.map((f) => stripMathDelimiters(f)).filter(Boolean).slice(0, 4),
      };
    })
    .filter((s) => s.points.length > 0 || s.formulas.length > 0);

  if (sections.length === 0) {
    throw new CannotUse(
      'There is no typed text or formula on these slides yet. Add text or sticky notes, or connect an AI provider in AI Settings so handwriting can be read.'
    );
  }

  const practice: HandoutPracticeItem[] = [];
  if (req.includePractice !== false) {
    questions.slice(0, 3).forEach((q) => practice.push({ question: q, answer: 'Discussed in class — check your notes.' }));
    keyTerms.slice(0, Math.max(0, 4 - practice.length)).forEach((k) =>
      practice.push({ question: `In your own words, what does “${k.term}” mean?`, answer: k.definition })
    );
  }

  const title = req.roomTitle?.trim() || sections[0].heading;
  return {
    id: makeId(),
    title: `${title} — notes`.slice(0, 90),
    overview: `Notes from ${req.pages.length} slide${req.pages.length === 1 ? '' : 's'} of ${
      req.roomTitle?.trim() ? `“${req.roomTitle.trim()}”` : 'this lesson'
    }${req.subject ? ` (${req.subject})` : ''}, organised for revision.`,
    sections,
    keyTerms,
    practice,
    takeaways: sections
      .filter((s) => s.points.length > 0)
      .slice(0, 3)
      .map((s) => s.points[0]),
    providerUsed: 'Offline handout',
    createdAt: Date.now(),
  };
}

export async function generateLessonHandout(req: HandoutRequest): Promise<LessonHandout> {
  const aiOut = await runConfiguredJsonAI({
    provider: req.provider,
    geminiKey: req.geminiKey,
    geminiModel: req.geminiModel,
    anthropicKey: req.anthropicKey,
    anthropicModel: req.anthropicModel,
    systemPrompt: buildSystemPrompt(req),
    userPrompt: buildUserPrompt(req),
    imageBase64: req.imageBase64,
    maxTokens: 4096,
    schema: FORM,
  });
  if (!aiOut) return buildOfflineHandout(req);
  return normalizeHandout(aiOut.raw, req, aiOut.providerUsed);
}
