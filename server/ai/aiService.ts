import { NothingUsable } from './errors';
import crypto from 'node:crypto';
import { demoOr, ownWords } from '../aiContext';
import {
  AIAction,
  AIArtifact,
  AIGenerateRequest,
  AnimationArtifact,
  DashboardArtifact,
  NotesArtifact,
  QuizArtifact,
} from '../../shared/types';
import { generateDemoArtifact } from './demoEngine';
import { choiceForm, fields, list, text, type JsonSchema } from './jsonSchema';
import { getEnvAIStatus, runConfiguredJsonAI } from './providerRunner';
import { readChoices, readPrompt, ownIds } from './quizItems';

export { getEnvAIStatus };

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

function buildSystemPrompt(action: AIAction): string {
  const baseRule =
    'You are LuminaBoard Classroom AI, an expert STEM & humanities instructional designer assisting a teacher in real time. Analyze the provided whiteboard capture image and/or text notes carefully. Return ONLY a single valid JSON object matching the exact requested schema — no markdown fences, no commentary.';

  if (action === 'quiz') {
    return `${baseRule}
Create an engaging classroom check-for-understanding quiz (3 to 5 questions) directly derived from the whiteboard content.
JSON schema:
{
  "title": "string",
  "sourceSummary": "1 concise sentence summarizing what was captured from the board",
  "questions": [
    {
      "id": "q1",
      "type": "mcq" | "tf",
      "prompt": "string",
      "options": ["option A", "option B", ...],
      "correctIndex": 0,
      "explanation": "clear pedagogical explanation"
    }
  ]
}`;
  }

  if (action === 'dashboard') {
    return `${baseRule}
Create an interactive visual analytics / mathematical dashboard helping students grasp the relationships on the board.
If the topic involves equations/functions/physics/math, ALWAYS include a "formulaPlot" with safe math syntax using only +, -, *, /, ^, sin, cos, tan, sqrt, abs, log, exp, pi, e, and variable x plus slider parameter names.
JSON schema:
{
  "title": "string",
  "subtitle": "string",
  "kpis": [
    { "label": "string", "value": "string", "delta": "optional short context", "tone": "indigo" | "emerald" | "amber" | "rose" }
  ],
  "charts": [
    {
      "id": "chart-1",
      "title": "string",
      "chartType": "line" | "bar" | "area" | "scatter" | "pie",
      "xKey": "xFieldName",
      "series": [{ "key": "yFieldName", "label": "Series Label", "color": "#4f46e5" }],
      "data": [{ "xFieldName": "label", "yFieldName": 42 }]
    }
  ],
  "formulaPlot": {
    "title": "optional string",
    "xMin": 0,
    "xMax": 10,
    "xLabel": "x",
    "yLabel": "y",
    "equations": [{ "label": "y(x)", "expr": "A * sin(w * x)", "color": "#4f46e5" }],
    "sliders": [{ "name": "A", "label": "Amplitude", "min": 0.5, "max": 5, "step": 0.1, "defaultValue": 1.5, "unit": "" }]
  },
  "insights": ["2 to 3 crisp classroom takeaways"]
}`;
  }

  if (action === 'animation') {
    return `${baseRule}
Build an interactive, self-contained HTML5 visualization/simulation that brings the selected whiteboard concept to life!
CRITICAL RULES for "htmlCode":
- Must be a complete standalone <!doctype html> document with inline <style> and <script>.
- ZERO external CDNs, fonts, scripts, images, or network calls.
- Must automatically resize smoothly to its container using ResizeObserver and devicePixelRatio on Canvas or responsive SVG.
- Include dark slate studio styling (#0f172a background, high-contrast colors), interactive sliders/buttons (Play/Pause, Reset, parameter sliders), and live numerical readouts.
- Double check your JavaScript so there are zero syntax or runtime errors.
JSON schema:
{
  "title": "string",
  "description": "1-2 sentence explanation of the simulation",
  "learningGoals": ["goal 1", "goal 2", "goal 3"],
  "interactionHints": ["hint 1", "hint 2"],
  "htmlCode": "<!doctype html>..."
}`;
  }

  return `${baseRule}
Transform the whiteboard capture into clean, well-structured study notes, key formulas, and review flashcards for students.
JSON schema:
{
  "title": "string",
  "summary": "2-3 sentence cohesive summary",
  "keyPoints": ["bullet 1", "bullet 2", "bullet 3", "bullet 4"],
  "formulas": ["formula or definition 1", "formula 2"],
  "flashcards": [
    { "id": "fc-1", "front": "question or term", "back": "clear concise answer", "tag": "Topic" }
  ]
}`;
}

function buildUserPrompt(req: AIGenerateRequest): string {
  const lines: string[] = [
    `Action requested: ${req.action.toUpperCase()}`,
    `Class title: ${req.roomTitle || 'Classroom Session'}`,
    `Subject: ${req.subject || 'STEM / General'}`,
  ];
  if (req.extractedText?.trim()) {
    lines.push(`Text detected on the whiteboard:\n"""\n${req.extractedText.trim()}\n"""`);
  }
  if (req.prompt?.trim()) {
    lines.push(`Teacher's custom instruction: ${req.prompt.trim()}`);
  }
  if (req.imageBase64) {
    lines.push('An image of the selected whiteboard / screen region is attached. Use both visual diagrams/handwriting and text.');
  }
  return lines.join('\n\n');
}

function normalizeArtifact(
  raw: Record<string, unknown>,
  action: AIAction,
  providerUsed: string,
  sourceThumbnail?: string
): AIArtifact {
  const now = Date.now();
  const base = {
    createdAt: now,
    providerUsed,
    liveOnStudents: false,
    sourceThumbnail,
  };

  if (action === 'quiz') {
    const rawQuestions = Array.isArray(raw.questions) ? raw.questions : [];
    const questions = rawQuestions
      .filter((q): q is Record<string, unknown> => Boolean(q && typeof q === 'object'))
      .flatMap((q, idx) => {
        const prompt = readPrompt(q);
        const choices = readChoices(q);
        if (!prompt || !choices) return [];
        return [{
          id: String(q.id || `q${idx + 1}`),
          type: (q.type === 'tf' ? 'tf' : 'mcq') as 'mcq' | 'tf',
          prompt,
          ...choices,
          explanation: String(q.explanation || ownWords('Look at the notes on the board again.')),
        }];
      });

    if (questions.length === 0) {
      throw new NothingUsable('Lumina’s answer had no questions in it. Try again.');
    }

    return {
      id: makeId('quiz'),
      kind: 'quiz',
      ...base,
      title: String(raw.title || ownWords('Class quiz')),
      sourceSummary: String(raw.sourceSummary || ownWords('From what is on the board.')),
      revealed: false,
      questions: ownIds(questions),
    } satisfies QuizArtifact;
  }

  if (action === 'dashboard') {
    const kpis = Array.isArray(raw.kpis)
      ? raw.kpis
          .filter((k): k is Record<string, unknown> => Boolean(k && typeof k === 'object'))
          // A number that doesn't say what it is, or a name without its number, tells nothing.
          .filter((k) => k.label && (k.value || k.value === 0))
          .slice(0, 4)
          .map((k) => ({
            label: String(k.label),
            value: String(k.value),
            delta: k.delta ? String(k.delta) : undefined,
            tone: (['indigo', 'emerald', 'amber', 'rose'].includes(String(k.tone))
              ? String(k.tone)
              : 'indigo') as 'indigo' | 'emerald' | 'amber' | 'rose',
          }))
      : [];

    const charts = Array.isArray(raw.charts)
      ? raw.charts
          .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
          .slice(0, 3)
          .map((c, idx) => ({
            id: String(c.id || `chart-${idx + 1}`),
            title: String(c.title || ownWords('Chart')),
            chartType: (['line', 'bar', 'area', 'scatter', 'pie'].includes(String(c.chartType))
              ? String(c.chartType)
              : 'bar') as 'line' | 'bar' | 'area' | 'scatter' | 'pie',
            xKey: String(c.xKey || 'label'),
            series: Array.isArray(c.series)
              ? c.series
                  .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
                  .map((s) => ({
                    key: String(s.key || 'value'),
                    label: String(s.label || ownWords('Value')),
                    color: String(s.color || '#4f46e5'),
                  }))
              : [{ key: 'value', label: ownWords('Value'), color: '#4f46e5' }],
            data: Array.isArray(c.data)
              ? (c.data.filter((d) => d && typeof d === 'object') as Array<Record<string, string | number>>)
              : [],
          }))
          .filter((c) => c.data.length > 0)
      : [];

    let formulaPlot: DashboardArtifact['formulaPlot'] = undefined;
    if (raw.formulaPlot && typeof raw.formulaPlot === 'object') {
      const fp = raw.formulaPlot as Record<string, unknown>;
      const equations = (Array.isArray(fp.equations) ? fp.equations : []).filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object' && (e as Record<string, unknown>).expr));
      if (equations.length > 0) {
        formulaPlot = {
          title: String(fp.title || ownWords('Graph')),
          xMin: typeof fp.xMin === 'number' ? fp.xMin : 0,
          xMax: typeof fp.xMax === 'number' && fp.xMax > (typeof fp.xMin === 'number' ? fp.xMin : 0) ? fp.xMax : 10,
          xLabel: String(fp.xLabel || 'x'),
          yLabel: String(fp.yLabel || 'y'),
          equations: equations.map((e) => ({
            label: String(e.label || 'y(x)'),
            expr: String(e.expr),
            color: String(e.color || '#4f46e5'),
          })),
          sliders: Array.isArray(fp.sliders)
            ? fp.sliders
                .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
                .map((s) => ({
                  name: String(s.name || 'a'),
                  label: String(s.label || s.name || 'a'),
                  min: typeof s.min === 'number' ? s.min : 0,
                  max: typeof s.max === 'number' ? s.max : 10,
                  step: typeof s.step === 'number' && s.step > 0 ? s.step : 0.1,
                  defaultValue: typeof s.defaultValue === 'number' ? s.defaultValue : 1,
                  unit: s.unit ? String(s.unit) : undefined,
                }))
            : [],
        };
      }
    }

    const insights = Array.isArray(raw.insights) ? raw.insights.map((i) => String(i)) : [];

    if (!kpis.length && !charts.length && !formulaPlot && !insights.length) throw new NothingUsable('The AI response did not include any usable content. Try rephrasing the request.');
    return {
      id: makeId('dash'),
      kind: 'dashboard',
      ...base,
      title: String(raw.title || ownWords('Data and charts')),
      subtitle: String(raw.subtitle || ''),
      kpis,
      charts,
      formulaPlot,
      insights,
    } satisfies DashboardArtifact;
  }

  if (action === 'animation') {
    const htmlCode = String(raw.htmlCode || '');
    if (!htmlCode.includes('<') || htmlCode.length < 100) {
      throw new NothingUsable('Lumina’s answer had no animation that works. Try again.');
    }
    return {
      id: makeId('anim'),
      kind: 'animation',
      ...base,
      title: String(raw.title || ownWords('Animation')),
      description: String(raw.description || ''),
      learningGoals: Array.isArray(raw.learningGoals)
        ? raw.learningGoals.map((g) => String(g)).slice(0, 4)
        : [],
      interactionHints: Array.isArray(raw.interactionHints)
        ? raw.interactionHints.map((h) => String(h)).slice(0, 3)
        : [],
      htmlCode,
    } satisfies AnimationArtifact;
  }

  const flashcards = Array.isArray(raw.flashcards)
    ? raw.flashcards
        .filter((f): f is Record<string, unknown> => Boolean(f && typeof f === 'object'))
        .filter((f) => f.front && f.back)
        .map((f, idx) => ({
          id: String(f.id || `fc-${idx + 1}`),
          front: String(f.front),
          back: String(f.back),
          tag: String(f.tag || ownWords('Revision')),
        }))
    : [];
  const keyPoints = Array.isArray(raw.keyPoints) ? raw.keyPoints.map((k) => String(k)).filter((k) => k.trim()) : [];
  const formulas = Array.isArray(raw.formulas) ? raw.formulas.map((f) => String(f)).filter((f) => f.trim()) : [];
  if (!raw.summary && !keyPoints.length && !formulas.length && !flashcards.length) throw new NothingUsable('The AI response did not include any usable content. Try rephrasing the request.');

  return {
    id: makeId('notes'),
    kind: 'notes',
    ...base,
    title: String(raw.title || ownWords('Notes')),
    summary: String(raw.summary || ''),
    keyPoints,
    formulas,
    flashcards: ownIds(flashcards),
  } satisfies NotesArtifact;
}

/** Not the dashboard: the columns of its charts have names of their own, which a fixed form cannot hold. */
const FORMS: Partial<Record<AIAction, JsonSchema>> = {
  quiz: fields({ title: text(), sourceSummary: text(), questions: list(choiceForm(['mcq', 'tf'])) }),
  notes: fields({ title: text(), summary: text(), keyPoints: list(text()), formulas: list(text()), flashcards: list(fields({ id: text(), front: text(), back: text(), tag: text() })) }),
  animation: fields({ title: text(), description: text(), learningGoals: list(text()), interactionHints: list(text()), htmlCode: text() }),
};

export async function generateAIArtifact(req: AIGenerateRequest): Promise<AIArtifact> {
  const aiOut = await runConfiguredJsonAI({
    provider: req.provider,
    geminiKey: req.geminiKey,
    geminiModel: req.geminiModel,
    anthropicKey: req.anthropicKey,
    anthropicModel: req.anthropicModel,
    systemPrompt: buildSystemPrompt(req.action),
    userPrompt: buildUserPrompt(req),
    imageBase64: req.imageBase64,
    maxTokens: req.action === 'animation' ? 6144 : 4096,
    schema: FORMS[req.action],
  });

  if (!aiOut) {
    return demoOr(`make that ${req.action}`, () =>
      generateDemoArtifact({
        action: req.action,
        extractedText: req.extractedText,
        prompt: req.prompt,
        subject: req.subject,
        roomTitle: req.roomTitle,
        sourceThumbnail: req.imageBase64,
      })
    );
  }

  return normalizeArtifact(aiOut.raw, req.action, aiOut.providerUsed, req.imageBase64);
}
