import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import {
  AIProviderMode,
  BoardBackground,
  BoardElement,
  BoardPage,
  ImportedSource,
  QuizArtifact,
} from '../../shared/types';
import { runConfiguredJsonAI } from './providerRunner';

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const norm = ip.toLowerCase();
    if (norm === '::1' || norm === '::') return true;
    if (norm.startsWith('fc') || norm.startsWith('fd') || norm.startsWith('fe80')) return true;
    if (norm.startsWith('::ffff:')) {
      return isPrivateIp(norm.slice(7));
    }
    return false;
  }
  return true;
}

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid URL format. Include https:// or http://.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs are allowed.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === '0.0.0.0'
  ) {
    throw new Error('Local or private network URLs are blocked.');
  }

  if (net.isIP(host)) {
    if (isPrivateIp(host)) {
      throw new Error('Private IP addresses are blocked.');
    }
    return parsed;
  }

  try {
    const records = await dns.lookup(host, { all: true });
    if (records.length === 0 || records.some((r) => isPrivateIp(r.address))) {
      throw new Error('URL resolves to a private or unreachable network address.');
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('private')) throw err;
    throw new Error(`Could not resolve hostname "${host}".`);
  }

  return parsed;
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
  let targetUrl = await assertSafePublicUrl(rawUrl);

  // Convert arXiv PDF URLs into abstract URLs to grab clean metadata & abstract
  if (targetUrl.hostname.includes('arxiv.org') && targetUrl.pathname.startsWith('/pdf/')) {
    const paperId = targetUrl.pathname.replace(/^\/pdf\//, '').replace(/\.pdf$/i, '');
    targetUrl = new URL(`https://arxiv.org/abs/${paperId}`);
  }

  const res = await fetch(targetUrl.toString(), {
    signal: AbortSignal.timeout(10000),
    headers: {
      'User-Agent': 'LuminaBoard-ClassroomImporter/3.0',
      Accept: 'text/html, text/plain;q=0.9',
    },
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch URL (HTTP ${res.status}).`);
  }

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/pdf')) {
    throw new Error(
      'Direct binary PDF URLs cannot be parsed over URL fetch yet — download the PDF and drop it directly into the PDF Importer tab!'
    );
  }

  const rawBody = (await res.text()).slice(0, 2_000_000);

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
    throw new Error('Could not extract readable text from that web page.');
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

function demoSourcePlan(title: string, rawText: string, subject: string): {
  summary: string;
  keyConcepts: string[];
  formulas: string[];
  slides: SlidePlan[];
} {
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
      text: 'Key Ideas &\nSource Focus',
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
      label: 'Extracted Key Expression',
      color: '#312e81',
      fontSize: 24,
      createdAt: now,
    });
  }

  elements.push({
    id: makeId('txt'),
    kind: 'text',
    x: 410,
    y: 748,
    text: `Discussion Prompt: ${plan.discussionPrompt}`,
    color: '#4338ca',
    fontSize: 19,
    fontWeight: 'bold',
    createdAt: now,
  });

  return {
    id: makeId('page'),
    title: plan.title.slice(0, 28),
    background,
    elements,
    createdAt: now,
  };
}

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
      "latexFormula": "optional pure KaTeX LaTeX expression without $ signs",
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

  let plan = demoSourcePlan(cleanTitle, rawSnippet, subject);
  let providerUsed = 'Smart Source Analyzer';
  let quizQuestions: QuizArtifact['questions'] = [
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
    });

    if (aiOut) {
      const r = aiOut.raw;
      providerUsed = aiOut.providerUsed;
      const aiSlides = Array.isArray(r.slides)
        ? r.slides
            .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
            .slice(0, 4)
            .map((s, idx) => ({
              title: String(s.title || `${cleanTitle} (${idx + 1})`),
              bullets: Array.isArray(s.bullets) ? s.bullets.map(String).slice(0, 5) : [],
              latexFormula: s.latexFormula ? String(s.latexFormula) : undefined,
              discussionPrompt: String(s.discussionPrompt || 'Discuss with a neighbor.'),
            }))
        : [];
      if (aiSlides.length > 0) {
        plan = {
          summary: String(r.summary || plan.summary),
          keyConcepts: Array.isArray(r.keyConcepts) ? r.keyConcepts.map(String).slice(0, 6) : plan.keyConcepts,
          formulas: Array.isArray(r.formulas) ? r.formulas.map(String).slice(0, 4) : plan.formulas,
          slides: aiSlides,
        };
      }
      if (Array.isArray(r.quizQuestions) && r.quizQuestions.length > 0) {
        quizQuestions = r.quizQuestions
          .filter((q): q is Record<string, unknown> => Boolean(q && typeof q === 'object'))
          .slice(0, 4)
          .map((q, i) => ({
            id: String(q.id || `sq-${i + 1}`),
            type: (q.type === 'tf' ? 'tf' : 'mcq') as 'mcq' | 'tf',
            prompt: String(q.prompt || `Question ${i + 1}`),
            options: Array.isArray(q.options) ? q.options.map(String) : ['True', 'False'],
            correctIndex: typeof q.correctIndex === 'number' ? q.correctIndex : 0,
            explanation: String(q.explanation || 'Refer to the imported reading.'),
          }));
      }
    }
  } catch {
    // Fallback cleanly to deterministic Smart Source Analyzer
  }

  const source: ImportedSource = {
    id: makeId('src'),
    kind: params.kind,
    title: cleanTitle,
    url: params.url,
    authors: params.authors,
    summary: plan.summary,
    keyConcepts: plan.keyConcepts,
    formulas: plan.formulas,
    rawTextSnippet: rawSnippet.slice(0, 2200),
    pageCount: params.pageCount,
    addedAt: now,
  };

  const pages = plan.slides.map((sl) => slidePlanToBoardPage(sl, params.background || 'cornell'));

  const quizArtifact: QuizArtifact | undefined =
    params.includeQuiz !== false
      ? {
          id: makeId('quiz'),
          kind: 'quiz',
          title: `Reading Check: ${cleanTitle.slice(0, 42)}`,
          createdAt: now,
          providerUsed,
          liveOnStudents: false,
          sourceSummary: `Generated from imported ${params.kind}: ${cleanTitle}`,
          questions: quizQuestions,
          revealed: false,
        }
      : undefined;

  return { source, pages, quizArtifact };
}
