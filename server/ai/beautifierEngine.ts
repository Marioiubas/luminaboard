import { AIProviderMode } from '../../shared/types';
import { AIUnavailableError, demoOr, ownWords } from '../aiContext';
import { fields, text } from './jsonSchema';
import { runConfiguredJsonAI } from './providerRunner';

export interface BeautifyResult {
  latex: string;
  label: string;
  providerUsed: string;
}

function demoBeautify(extractedText = '', prompt = '', subject = ''): BeautifyResult {
  const combined = `${extractedText} ${prompt} ${subject}`.toLowerCase();

  if (/range|r\s*=|projectile|v0|sin\(2/.test(combined)) {
    return {
      latex: String.raw`x(t) = v_0 \cos(\theta)\,t, \quad y(t) = v_0 \sin(\theta)\,t - \frac{1}{2}gt^2, \quad R = \frac{v_0^2 \sin(2\theta)}{g}`,
      label: 'Typeset Kinematics Equations',
      providerUsed: 'Smart Beautifier',
    };
  }
  if (/sine|wave|omega|period|unit circle/.test(combined)) {
    return {
      latex: String.raw`y(x) = A \sin(\omega x + \phi), \qquad T = \frac{2\pi}{\omega}`,
      label: 'Typeset Sinusoidal Wave',
      providerUsed: 'Smart Beautifier',
    };
  }
  if (/quadratic|parabola|derivative|ax\^?2/.test(combined)) {
    return {
      latex: String.raw`f(x) = ax^2 + bx + c \implies f'(x) = 2ax + b, \quad x_{\text{vertex}} = -\frac{b}{2a}`,
      label: 'Typeset Quadratic & Derivative',
      providerUsed: 'Smart Beautifier',
    };
  }
  if (/mitosis|cell|2n/.test(combined)) {
    return {
      latex: String.raw`\text{Parent Cell }(2n) \xrightarrow{\text{S-Phase + PMAT}} 2 \times \text{Daughter Cells }(2n)`,
      label: 'Typeset Cell Division Summary',
      providerUsed: 'Smart Beautifier',
    };
  }
  if (/energy|solar|clean|demand/.test(combined)) {
    return {
      latex: String.raw`\text{Net Load} = P_{\text{demand}} - \left(P_{\text{solar}} + P_{\text{wind}}\right), \quad \eta_{\text{clean}} = \frac{E_{\text{clean}}}{E_{\text{total}}} \times 100\%`,
      label: 'Typeset Grid Balance Equation',
      providerUsed: 'Smart Beautifier',
    };
  }

  const clean = (extractedText || prompt || 'y = f(x)').trim().replace(/\n+/g, ' \\\\ ');
  return {
    latex: String.raw`\text{${clean.replace(/[{}\\]/g, '')}}`,
    label: 'Cleaned Board Expression',
    providerUsed: 'Smart Beautifier',
  };
}

export async function beautifyBoardSelection(params: {
  imageBase64?: string;
  extractedText?: string;
  prompt?: string;
  subject?: string;
  provider?: AIProviderMode;
  geminiKey?: string;
  geminiModel?: string;
  anthropicKey?: string;
  anthropicModel?: string;
}): Promise<BeautifyResult> {
  const systemPrompt = `You transcribe handwritten whiteboard math, physics formulas, chemistry notation, or rough notes into crisp, valid KaTeX-compatible LaTeX.
Return ONLY valid JSON:
{
  "latex": "pure LaTeX math string without outer $ or $$ delimiters",
  "label": "short 2-5 word title"
}`;

  const userPrompt = [
    `Subject: ${params.subject || 'STEM'}`,
    params.extractedText ? `Detected board text:\n${params.extractedText}` : '',
    params.prompt ? `Teacher guidance: ${params.prompt}` : '',
    'Convert the attached whiteboard region into clean KaTeX LaTeX.',
  ]
    .filter(Boolean)
    .join('\n\n');

  try {
    const aiOut = await runConfiguredJsonAI({
      provider: params.provider,
      geminiKey: params.geminiKey,
      geminiModel: params.geminiModel,
      anthropicKey: params.anthropicKey,
      anthropicModel: params.anthropicModel,
      systemPrompt,
      userPrompt,
      imageBase64: params.imageBase64,
      maxTokens: 1024,
      schema: fields({ latex: text(), label: text() }),
    });

    if (!aiOut) {
      return demoOr('tidy that up', () => demoBeautify(params.extractedText, params.prompt, params.subject));
    }

    const rawLatex = String(aiOut.raw.latex || '')
      .replace(/^\$\$|\$\$$/g, '')
      .replace(/^\$|\$$/g, '')
      .trim();

    if (!rawLatex) {
      throw new AIUnavailableError('The AI could not read that handwriting. Try selecting it again.');
    }

    return {
      latex: rawLatex,
      label: String(aiOut.raw.label || ownWords('Formula')),
      providerUsed: aiOut.providerUsed,
    };
  } catch (err) {
    return demoOr('tidy that up', () => demoBeautify(params.extractedText, params.prompt, params.subject), err);
  }
}
