import { NothingUsable } from './errors';
import crypto from 'node:crypto';
import {
  AIProviderMode,
  BoardBackground,
  BoardElement,
  BoardPage,
  ImportedSource,
  QuizArtifact,
} from '../../shared/types';
import { choiceForm, fields, list, text } from './jsonSchema';
import { demoOr, ownWords } from '../aiContext';
import { runConfiguredJsonAI } from './providerRunner';
import { ownIds, readChoices, readPrompt } from './quizItems';
import { VOICE_BACKGROUNDS } from '../../shared/voiceTools';
import { assertPublicUrlShape, safeFetchText } from '../safeFetch';

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export interface FetchedSourceText {
  title: string;
  url: string;
  authors?: string;
  rawText: string;
}

export async function fetchSourceFromUrl(rawUrl: string): Promise<FetchedSourceText> {
  let targetUrl = assertPublicUrlShape(rawUrl);

  // Convert arXiv PDF URLs into abstract URLs to grab clean metadata & abstract
  if (targetUrl.hostname.includes('arxiv.org') && targetUrl.pathname.startsWith('/pdf/')) {
    const paperId = targetUrl.pathname.replace(/^\/pdf\//, '').replace(/\.pdf$/i, '');
    targetUrl = new URL(`https://arxiv.org/abs/${paperId}`);
  }

  // Each redirect and the connection's own address are checked; the body stops at 2 MB.
  const res = await safeFetchText(targetUrl, {
    timeoutMs: 10000,
    maxBytes: 2_000_000,
    headers: {
      'User-Agent': 'LuminaBoard-ClassroomImporter/3.0',
      Accept: 'text/html, text/plain;q=0.9',
    },
  });
  targetUrl = new URL(res.url);

  if (res.status < 200 || res.status >= 300) {
    throw new Error(`Failed to fetch URL (HTTP ${res.status}).`);
  }

  const contentType = res.contentType;
  if (contentType.includes('application/pdf')) {
    throw new Error(
      'A PDF can’t be read from its address. Download it and put the file in the PDF tab.'
    );
  }

  const rawBody = res.body;

  if (targetUrl.hostname.includes('arxiv.org') && targetUrl.pathname.startsWith('/abs/')) {
    const titleMatch = rawBody.match(/<h1[^>]*class="title[^"]*"[^>]*>([\s\S]*?)<\/h1>/i);
    const authorsMatch = rawBody.match(/<div[^>]*class="authors"[^>]*>([\s\S]*?)<\/div>/i);
    const absMatch = rawBody.match(/<blockquote[^>]*class="abstract[^"]*"[^>]*>([\s\S]*?)<\/blockquote>/i);

    const title = decodeHtmlEntities(
      (titleMatch?.[1] || 'arXiv Paper').replace(/<[^>]+>/g, '').replace(/^Title:\s*/i, '')
    );
    const authors = authorsMatch
      ? decodeHtmlEntities(authorsMatch[1].replace(/<[^>]+>/g, '').replace(/^Authors:\s*/i, ''))
      : undefined;
    const abstract = absMatch
      ? decodeHtmlEntities(absMatch[1].replace(/<[^>]+>/g, '').replace(/^Abstract:\s*/i, ''))
      : '';

    if (abstract) {
      return {
        title,
        url: targetUrl.toString(),
        authors,
        rawText: `${title}\n${authors ? `Authors: ${authors}\n` : ''}\n${abstract}`,
      };
    }
  }

  const titleTag = rawBody.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = decodeHtmlEntities((titleTag?.[1] || targetUrl.hostname).replace(/<[^>]+>/g, ''));

  const stripped = rawBody
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<header[\s\S]*?<\/header>/gi, ' ')
    .replace(/<\/(p|h1|h2|h3|h4|li|div|section)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');

  const lines = stripped
    .split('\n')
    .map((l) => decodeHtmlEntities(l))
    .filter((l) => l.length > 25)
    .slice(0, 60);

  const rawText = lines.join('\n').slice(0, 9000);
  if (!rawText) {
    throw new Error('No text could be read on that page.');
  }

  return {
    title: title.slice(0, 120),
    url: targetUrl.toString(),
    rawText,
  };
}

interface SlidePlan {
  title: string;
  bullets: string[];
  latexFormula?: string;
  discussionPrompt: string;
}

interface SourcePlan {
  summary: string;
  keyConcepts: string[];
  formulas: string[];
  slides: SlidePlan[];
}

function demoQuestions(cleanTitle: string, plan: SourcePlan): QuizArtifact['questions'] {
  return [
    {
      id: 'sq1',
      type: 'mcq',
      prompt: `What is the central takeaway of "${cleanTitle}"?`,
      options: [
        plan.summary.slice(0, 90) || 'Core principle summarized on slide 1',
        'Unrelated historical footnote',
        'Purely experimental equipment list',
        'None of the concepts on the board',
      ],
      correctIndex: 0,
      explanation: `From ${cleanTitle}: ${plan.summary}`,
    },
    {
      id: 'sq2',
      type: 'tf',
      prompt: `True or False: "${plan.keyConcepts[0] || cleanTitle}" is identified as a core concept in this reading.`,
      options: ['True', 'False'],
      correctIndex: 0,
      explanation: `Key concepts extracted include: ${plan.keyConcepts.join(', ')}.`,
    },
  ];
}

function demoSourcePlan(title: string, rawText: string, subject: string): SourcePlan {
  const sentences = rawText
    .replace(/\n+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 22);

  const bulletPool = sentences.length > 0 ? sentences : [rawText.trim().slice(0, 160)];
  const chunk1 = bulletPool.slice(0, 3);
  const chunk2 = bulletPool.slice(3, 6);

  // Look for simple formula-like strings in text
  const formulaMatch = rawText.match(/[A-Za-z][A-Za-z0-9_()]*\s*=\s*[^.;\n]{3,42}/g);
  const formulas = formulaMatch ? Array.from(new Set(formulaMatch)).slice(0, 3) : [];

  const words = rawText
    .replace(/[^a-zA-Z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 6);
  const freq = new Map<string, number>();
  for (const w of words) {
    const low = w.toLowerCase();
    if (['because', 'through', 'between', 'however', 'during', 'should', 'within'].includes(low)) continue;
    freq.set(w, (freq.get(w) || 0) + 1);
  }
  const keyConcepts = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([w]) => w);

  const slides: SlidePlan[] = [
    {
      title: `${title.slice(0, 26)} — Core Concepts`,
      bullets: chunk1.length > 0 ? chunk1 : [`Key overview from ${title}`],
      latexFormula: formulas[0],
      discussionPrompt: `Which assumption in ${title} matters most when solving real ${subject} problems?`,
    },
  ];

  if (chunk2.length > 0 || formulas.length > 1) {
    slides.push({
      title: `${title.slice(0, 24)} — Deep Dive`,
      bullets: chunk2.length > 0 ? chunk2 : chunk1,
      latexFormula: formulas[1] || formulas[0],
      discussionPrompt: 'Use AI Lasso on any bullet here to launch a quick class check or simulation!',
    });
  }

  return {
    summary: bulletPool.slice(0, 2).join(' ') || `Structured reading notes extracted from ${title}.`,
    keyConcepts: keyConcepts.length > 0 ? keyConcepts : [subject || 'Core Theory'],
    formulas,
    slides,
  };
}

function slidePlanToBoardPage(plan: SlidePlan, background: BoardBackground = 'cornell'): BoardPage {
  const now = Date.now();
  const elements: BoardElement[] = [
    {
      id: makeId('txt'),
      kind: 'text',
      x: 70,
      y: 34,
      text: plan.title,
      color: '#1e1b4b',
      fontSize: 30,
      fontWeight: 'bold',
      createdAt: now,
    },
    {
      id: makeId('txt'),
      kind: 'text',
      x: 70,
      y: 165,
      text: ownWords('Key ideas'),
      color: '#be123c',
      fontSize: 21,
      fontWeight: 'bold',
      createdAt: now,
    },
    {
      id: makeId('txt'),
      kind: 'text',
      x: 410,
      y: 165,
      text: plan.bullets.map((b, i) => `${i + 1}. ${b.slice(0, 130)}`).join('\n\n'),
      color: '#1e293b',
      fontSize: 21,
      createdAt: now,
    },
  ];

  if (plan.latexFormula) {
    elements.push({
      id: makeId('math'),
      kind: 'math',
      x: 410,
      y: 575,
      latex: plan.latexFormula.replace(/^\$+|\$+$/g, ''),
      label: ownWords('Formula'),
      color: '#312e81',
      fontSize: 24,
      createdAt: now,
    });
  }

  if (plan.discussionPrompt.trim()) {
    elements.push({
      id: makeId('txt'),
      kind: 'text',
      x: 410,
      y: 748,
      text: `${ownWords('To discuss:')} ${plan.discussionPrompt}`,
      color: '#4338ca',
      fontSize: 19,
      fontWeight: 'bold',
      createdAt: now,
    });
  }

  return {
    id: makeId('page'),
    title: plan.title.slice(0, 28),
    background,
    elements,
    createdAt: now,
  };
}

const FORM = fields({
  summary: text(),
  keyConcepts: list(text()),
  formulas: list(text()),
  slides: list(fields({ title: text(), bullets: list(text()), latexFormula: text(), discussionPrompt: text() })),
  quizQuestions: list(choiceForm(['mcq', 'tf'])),
});

export async function buildSmartLessonFromSource(params: {
  kind: 'pdf' | 'url' | 'excerpt';
  title: string;
  rawText: string;
  url?: string;
  authors?: string;
  pageCount?: number;
  subject?: string;
  background?: BoardBackground;
  includeQuiz?: boolean;
  provider?: AIProviderMode;
  geminiKey?: string;
  geminiModel?: string;
  anthropicKey?: string;
  anthropicModel?: string;
}): Promise<{
  source: ImportedSource;
  pages: BoardPage[];
  quizArtifact?: QuizArtifact;
}> {
  const cleanTitle = params.title.trim() || 'Imported Reading';
  const subject = params.subject?.trim() || 'STEM / General';
  const rawSnippet = params.rawText.trim().slice(0, 7500);
  const now = Date.now();

  const systemPrompt = `You are LuminaBoard's Textbook & Research Paper Lesson Builder.
Convert the provided book/paper text into 1 to 3 clean interactive whiteboard teaching slides + a concise source summary + optional 3-question check quiz.
Return ONLY valid JSON:
{
  "summary": "2-3 sentence cohesive synthesis",
  "keyConcepts": ["concept 1", "concept 2", "concept 3", "concept 4"],
  "formulas": ["clean LaTeX or text formula"],
  "slides": [
    {
      "title": "short slide title",
      "bullets": ["concise classroom teaching point 1", "point 2", "point 3"],
      "latexFormula": "pure KaTeX LaTeX expression without $ signs, or empty",
      "discussionPrompt": "thought-provoking question for the class"
    }
  ],
  "quizQuestions": [
    {
      "id": "q1",
      "type": "mcq",
      "prompt": "string",
      "options": ["A", "B", "C", "D"],
      "correctIndex": 0,
      "explanation": "string"
    }
  ]
}`;

  const userPrompt = `Source Title: ${cleanTitle}\nSubject: ${subject}\n${
    params.authors ? `Authors: ${params.authors}\n` : ''
  }\nExtracted Text:\n"""\n${rawSnippet}\n"""`;

  let plan: SourcePlan = { summary: '', keyConcepts: [], formulas: [], slides: [] };
  let providerUsed = '';
  let quizQuestions: QuizArtifact['questions'] = [];
  /** A ready-made reading: development and demo classrooms only. */
  const sample = () => {
    plan = demoSourcePlan(cleanTitle, rawSnippet, subject);
    providerUsed = 'Smart Source Analyzer';
    quizQuestions = demoQuestions(cleanTitle, plan);
  };

  try {
    const aiOut = await runConfiguredJsonAI({
      provider: params.provider,
      geminiKey: params.geminiKey,
      geminiModel: params.geminiModel,
      anthropicKey: params.anthropicKey,
      anthropicModel: params.anthropicModel,
      systemPrompt,
      userPrompt,
      maxTokens: 3200,
      schema: FORM,
    });

    if (!aiOut) demoOr('make slides from this', sample);
    else {
      const r = aiOut.raw;
      const strings = (v: unknown, max: number) => (Array.isArray(v) ? v.map((x) => String(x ?? '').trim()).filter(Boolean).slice(0, max) : []);
      providerUsed = aiOut.providerUsed;
      const slides = (Array.isArray(r.slides) ? r.slides : [])
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
        .map((s) => ({ title: String(s.title || '').trim(), bullets: strings(s.bullets, 5), latexFormula: s.latexFormula ? String(s.latexFormula) : undefined, discussionPrompt: String(s.discussionPrompt || '') }))
        .filter((s) => s.bullets.length || s.latexFormula)
        .slice(0, 4)
        .map((s, i) => ({ ...s, title: s.title || (i ? `${cleanTitle} (${i + 1})` : cleanTitle) }));
      plan = { summary: String(r.summary || ''), keyConcepts: strings(r.keyConcepts, 6), formulas: strings(r.formulas, 4), slides };
      quizQuestions = ownIds(
        (Array.isArray(r.quizQuestions) ? r.quizQuestions : [])
          .filter((q): q is Record<string, unknown> => Boolean(q && typeof q === 'object'))
          .flatMap((q, i) => {
            const prompt = readPrompt(q);
            const choices = readChoices(q);
            return prompt && choices
              ? [{
                  id: String(q.id || `sq-${i + 1}`),
                  type: (q.type === 'tf' ? 'tf' : 'mcq') as 'mcq' | 'tf',
                  prompt,
                  ...choices,
                  explanation: String(q.explanation || ownWords('Look at the text again.')),
                }]
              : [];
          })
          .slice(0, 4)
      );
    }
  } catch (err) {
    demoOr('make slides from this', sample, err);
  }
  if (!plan.slides.length) throw new NothingUsable('Lumina’s answer had no slides in it. Try again.');

  const source: ImportedSource = {
    id: makeId('src'),
    kind: params.kind,
    title: cleanTitle,
    url: params.url,
    authors: typeof params.authors === 'string' ? params.authors.slice(0, 300) : undefined,
    summary: plan.summary,
    keyConcepts: plan.keyConcepts,
    formulas: plan.formulas,
    rawTextSnippet: rawSnippet.slice(0, 2200),
    pageCount: Number.isInteger(params.pageCount) ? params.pageCount : undefined,
    addedAt: now,
  };

  const pages = plan.slides.map((sl) => slidePlanToBoardPage(sl, (VOICE_BACKGROUNDS as readonly unknown[]).includes(params.background) ? params.background : 'cornell'));

  const quizArtifact: QuizArtifact | undefined =
    params.includeQuiz !== false && quizQuestions.length > 0
      ? {
          id: makeId('quiz'),
          kind: 'quiz',
          title: `${ownWords('Questions:')} ${cleanTitle.slice(0, 42)}`,
          createdAt: now,
          providerUsed,
          liveOnStudents: false,
          sourceSummary: cleanTitle,
          questions: quizQuestions,
          revealed: false,
        }
      : undefined;

  return { source, pages, quizArtifact };
}
