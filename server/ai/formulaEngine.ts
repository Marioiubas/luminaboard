import { fields, text } from './jsonSchema';
import { runConfiguredJsonAI } from './providerRunner';
import { FORMULA_PROMPT } from '../prompts/liveLesson';
import { isEquationLike, plainToLatex, toGreekNotation } from '../../shared/mathText';
import { findCommonFormula, type CommonFormula } from '../../shared/commonFormulas';
import { currentAIContext } from '../aiContext';

export interface FormulaResult {
  latex: string;
  label?: string;
  /** Why no formula came back (AI unsure, no AI key, too long). */
  reply?: string;
  /** plain = typed math converted; table = a common formula; ai = written by the model. */
  source: 'plain' | 'table' | 'ai';
  providerUsed: string | null;
  latencyMs: number;
}

/** A Greek name over a formula in an English lesson: the teacher's own name for it, or none. */
function inTheLanguage(label: string, request: string): string {
  if (currentAIContext()?.language !== 'en' || !/[\u0370-\u03ff]{3}/.test(label)) return label;
  return /^[\p{Script=Latin}'’ -]{3,40}$/u.test(request) && /\b(?:formula|law|rule|theorem|equation|identity)$/i.test(request) ? request[0].toUpperCase() + request.slice(1) : '';
}

/**
 * Turns a teacher's request into LaTeX for the board. Text that is already a formula is converted
 * without AI; a description or spoken math goes to the fast model.
 */
export async function writeFormula(req: { request: string; subject?: string }): Promise<FormulaResult> {
  const started = Date.now();
  const request = (req.request || '').trim().slice(0, 400);
  if (!request) return { latex: '', reply: 'Which formula?', source: 'plain', providerUsed: null, latencyMs: 0 };
  if (isEquationLike(request)) {
    return { latex: plainToLatex(request), source: 'plain', providerUsed: null, latencyMs: Date.now() - started };
  }
  // Common Λύκειο formulas are answered instantly, in the notation of the lesson's language.
  const fromTable = (common: CommonFormula): FormulaResult => {
    const greek = (currentAIContext()?.language ?? (/[\u0370-\u03ff]/.test(request) ? 'el' : 'en')) === 'el';
    return {
      latex: greek ? common.latex.el : common.latex.en,
      label: greek ? common.name.el : common.name.en,
      source: 'table',
      providerUsed: null,
      latencyMs: Date.now() - started,
    };
  };
  const common = findCommonFormula(request);
  if (common) return fromTable(common);
  const lesson = currentAIContext()?.language;
  const language = lesson && (lesson === 'el' ? 'Greek' : 'English');
  const ai = await runConfiguredJsonAI({
    memory: false,
    systemPrompt: FORMULA_PROMPT,
    userPrompt: `${req.subject ? `Lesson subject: ${req.subject}\n` : ''}${language ? `Language of "label" and "reply": ${language}\n` : ''}Teacher's request: ${request}`,
    schema: fields({ latex: text(), label: text(), reply: text() }),
    maxTokens: 400,
    fast: true,
    timeoutMs: 10000,
  });
  if (!ai) {
    const near = findCommonFormula(request, { loose: true });
    if (near) return fromTable(near);
    return {
      latex: '',
      reply: 'Writing a formula from a description needs an AI key. Type the formula instead, e.g. F = m·a.',
      source: 'ai',
      providerUsed: null,
      latencyMs: Date.now() - started,
    };
  }
  const rawLatex = typeof ai.raw.latex === 'string' ? ai.raw.latex.trim().replace(/^\$+|\$+$/g, '').trim().slice(0, 600) : '';
  const latex = currentAIContext()?.language === 'el' ? toGreekNotation(rawLatex) : rawLatex;
  const label = inTheLanguage(typeof ai.raw.label === 'string' ? ai.raw.label.trim().slice(0, 60) : '', request);
  const reply = typeof ai.raw.reply === 'string' ? ai.raw.reply.trim().slice(0, 400) : '';
  return {
    latex,
    label: label || undefined,
    reply: latex ? undefined : reply || 'I couldn’t tell which formula you meant.',
    source: 'ai',
    providerUsed: ai.providerUsed,
    latencyMs: Date.now() - started,
  };
}
