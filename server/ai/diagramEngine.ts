import { plainTitle, isExact } from '../../shared/diagram/exact';
import { changedDrawing, exactDrawing } from './exactDrawing';
import { addsToTriangle, sidesThatNeverClose } from './exactTriangle';
import { runConfiguredJsonAI } from './providerRunner';
import { DIAGRAM_PROMPT } from '../prompts/liveLesson';
import { currentAIContext } from '../aiContext';
import { layoutDiagram } from '../../shared/diagram/layout';
import { sanitizeDiagramSpec } from '../../shared/diagram/sanitize';
import { findDiagramPreset, graphFromFormula, presetCovers } from '../../shared/diagram/presets';
import { isTriangle, triangleSides, triangleSpec } from '../../shared/diagram/triangles';
import { isOrganised, LAYOUTS, organise, plainForm, type LayoutName } from '../../shared/diagram/organise';
import { foldedWithDigits } from './spokenNumbers';
import type { DiagramLayout, DiagramSpec } from '../../shared/diagram/types';

export interface DiagramResult {
  spec: DiagramSpec | null;
  layout: DiagramLayout | null;
  /** Better shown as a picture of the idea (`visualise`) than as one of these diagrams. */
  picture?: boolean;
  /** Why nothing came back (AI unsure, no AI key). */
  reply?: string;
  /** preset = a ready-made diagram; ai = described by the model. */
  source: 'preset' | 'ai';
  providerUsed: string | null;
  latencyMs: number;
}

function lessonLang(request: string): 'el' | 'en' {
  return (currentAIContext()?.language ?? (/[\u0370-\u03ff]/.test(request) ? 'el' : 'en')) === 'el' ? 'el' : 'en';
}

/** Lays out a diagram description (already sanitized or not). Null when it isn't drawable. */
export function layoutSpec(input: unknown, lang: 'el' | 'en'): { spec: DiagramSpec; layout: DiagramLayout } | null {
  const spec = sanitizeDiagramSpec(input);
  if (!spec) return null;
  if (spec.title) spec.title = joinedIn(spec.title, lang);
  const layout = layoutDiagram(spec, { lang });
  return layout.prims.length ? { spec, layout } : null;
}

/** The AI put a Greek «και» between two formulas in an English lesson: the word in the language of the class. */
export function joinedIn(title: string, lang: 'el' | 'en'): string {
  const words = title.replace(/\$[^$]*\$/g, ' ');
  if (lang === 'en' && !/\p{Script=Greek}{4,}/u.test(words)) return title.replace(/(?<!\p{L})και(?!\p{L})/gu, 'and');
  if (lang === 'el' && !/(?!and)[a-z]{3,}/i.test(words)) return title.replace(/(?<!\p{L})and(?!\p{L})/gu, 'και');
  return title;
}

const NAMES_POINTS = /σημει|τομη|τεμν|κορυφη|(?<!τετραγωνικη )ριζ|ακροτατ|μεγιστ|ελαχιστ|εφαπτ|παραγωγ|κλιση|καμπη|μηδεν|αξον|point|intersect|meet|cross|vertex|(?<!square )root|zero|intercept|tangent|derivative|slope|gradient|max|min(?!us)|turning|inflection|mark|\(/;

/**
 * "plot x²-4x+3 and x-1": the curves only. The AI also marked points nobody asked for, one of them
 * wrong. A graph of quantities (υ–t) keeps its points: there they are the data.
 */
export function askedPoints(raw: Record<string, unknown>, request: string): Record<string, unknown> {
  const nested = raw.diagram && typeof raw.diagram === 'object';
  const d = (nested ? raw.diagram : raw) as Record<string, unknown>;
  if (d.type !== 'graph' || !Array.isArray(d.points) || NAMES_POINTS.test(foldedWithDigits(request))) return raw;
  const curves = Array.isArray(d.curves) ? (d.curves as Array<Record<string, unknown> | null>) : [];
  const axis = (d.x as { label?: unknown } | undefined)?.label;
  if (!curves.length || !curves.every((c) => c?.expr) || (axis && !/^\$?[xχ]\$?$/i.test(String(axis).trim()))) return raw;
  const { points: _unasked, ...rest } = d;
  return nested ? { ...raw, diagram: rest } : rest;
}

/** The AI's table, chart or timeline: its rows, laid out by the app. */
function readOrganised(raw: Record<string, unknown>): DiagramSpec | null {
  const d = (raw.diagram && typeof raw.diagram === 'object' ? raw.diagram : raw) as Record<string, unknown>;
  if (!LAYOUTS.includes(d.layout as LayoutName)) return null;
  const texts = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' || typeof x === 'number').map(String) : []);
  const rows = (Array.isArray(d.rows) ? d.rows : []).map((r) => (Array.isArray(r) ? texts(r) : String(r)));
  return organise({ layout: d.layout as LayoutName, title: typeof d.title === 'string' ? d.title : undefined, columns: texts(d.columns), rows, unit: typeof d.unit === 'string' ? d.unit : undefined });
}

/**
 * Turns a teacher's request into a laid-out diagram. Common requests use a ready-made diagram;
 * anything else, and every change to an existing diagram, goes to the fast model.
 */
export async function drawDiagram(req: { request: string; subject?: string; previous?: unknown; /** A program of the slide that the drawing is of. */ about?: string }): Promise<DiagramResult> {
  const started = Date.now();
  const request = (req.request || '').trim().slice(0, 500);
  const lang = lessonLang(request);
  const done = (r: Omit<DiagramResult, 'latencyMs'>): DiagramResult => ({ ...r, latencyMs: Date.now() - started });
  if (!request) return done({ spec: null, layout: null, reply: 'What should I draw?', source: 'ai', providerUsed: null });

  const previous = req.previous ? sanitizeDiagramSpec(req.previous) : null;
  const exact = previous ? (isExact(previous) ? changedDrawing(previous, request) : addsToTriangle(previous, request)) : exactDrawing(request);
  if (previous && isExact(previous) && !exact) {
    return done({ spec: null, layout: null, reply: 'I can’t change this drawing that way. Move its sliders, or ask for the new one by its name.', source: 'preset', providerUsed: null });
  }
  if (exact) {
    const drawn = layoutSpec({ ...exact, title: plainTitle(exact, lang) }, lang);
    if (drawn) return done({ ...drawn, source: 'preset', providerUsed: null });
  }
  if (!previous) {
    // Three given sides have one right drawing: worked out here, not left to the AI.
    const sides = triangleSides(foldedWithDigits(request)) ?? sidesThatNeverClose(request);
    if (sides && !isTriangle(sides)) {
      return done({ spec: null, layout: null, reply: `No triangle has sides ${sides.join(', ')}: two sides together must be longer than the third.`, source: 'preset', providerUsed: null });
    }
    const triangle = sides && layoutSpec(triangleSpec(sides, lang), lang);
    if (triangle) return done({ ...triangle, source: 'preset', providerUsed: null });
    const plotted = graphFromFormula(request);
    if (plotted) {
      const out = layoutSpec(plotted, lang);
      if (out) return done({ ...out, source: 'preset', providerUsed: null });
    }
  }
  // A ready-made diagram answers a short, plain request at once. A request with details (numbers,
  // anything the ready-made one doesn't show) goes to the AI so they are drawn; the ready-made one is then only the fallback.
  const preset = previous || req.about ? null : findDiagramPreset(request);
  // «επίκεντρη γωνία εξήντα μοιρών»: a number said in words is a detail too.
  const plain = Boolean(preset) && presetCovers(preset!, request) && !/\d/.test(foldedWithDigits(request).replace(/\b2 (?=αντιστ|resist)/, ''));
  const usePreset = () => {
    const out = preset ? layoutSpec(preset.spec(lang), lang) : null;
    return out ? done({ ...out, source: 'preset', providerUsed: null }) : null;
  };
  if (preset && plain) {
    const out = usePreset();
    if (out) return out;
  }

  const ai = await runConfiguredJsonAI({
    memory: false,
    systemPrompt: DIAGRAM_PROMPT,
    userPrompt: [
      req.subject ? `Lesson subject: ${req.subject}` : '',
      `Class language: ${lang === 'el' ? 'Greek' : 'English'}`,
      previous ? `Current diagram:\n${JSON.stringify(isOrganised(previous) ? { type: 'organise', ...plainForm(previous) } : previous)}\nChange requested by the teacher: ${request}` : `Teacher's request: ${request}`,
      req.about ? `The program it is about (every command of it, in its order, with the words of its own conditions):\n${req.about.slice(0, 1500)}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
    maxTokens: 1800,
    fast: true,
    timeoutMs: 15000,
  });
  if (!ai) {
    const fallback = usePreset();
    if (fallback) return fallback;
    return done({
      spec: null,
      layout: null,
      reply: previous
        ? 'Changing a diagram in words needs an AI key.'
        : 'Drawing that needs an AI key. Pick one of the ready-made diagrams instead.',
      source: 'ai',
      providerUsed: null,
    });
  }
  const out = layoutSpec(readOrganised(ai.raw) ?? (previous ? ai.raw : askedPoints(ai.raw, request)), lang);
  if (!out && !previous && ai.raw.picture === true) return done({ spec: null, layout: null, picture: true, source: 'ai', providerUsed: ai.providerUsed });
  if (!out) {
    const reply = typeof ai.raw.reply === 'string' ? ai.raw.reply.trim().slice(0, 400) : '';
    return done({ spec: null, layout: null, reply: reply || 'I couldn’t tell what to draw.', source: 'ai', providerUsed: ai.providerUsed });
  }
  return done({ ...out, source: 'ai', providerUsed: ai.providerUsed });
}
