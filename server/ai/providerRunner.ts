import { AIProviderMode, AIProviderStatus } from '../../shared/types';
import { generateWithAnthropic } from './anthropicClient';
import { generateWithGemini } from './geminiClient';
import { chargeAICall, currentAIContext, unitsForCall } from '../aiContext';
import { memoryBlockFor } from '../schoolMemory';
import { languageInstruction, withCorePrompt } from '../prompts';

export function getEnvAIStatus(): AIProviderStatus {
  return {
    geminiConfiguredInEnv: Boolean(process.env.GEMINI_API_KEY?.trim()),
    anthropicConfiguredInEnv: Boolean(process.env.ANTHROPIC_API_KEY?.trim()),
    defaultGeminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-3.8-flash',
    defaultAnthropicModel: process.env.ANTHROPIC_MODEL?.trim() || 'claude-haiku-5-5',
  };
}

type JsonAIParams = Parameters<typeof runConfiguredJsonAI>[0];
type JsonAIResult = Awaited<ReturnType<typeof runConfiguredJsonAI>>;
let testOverride: ((params: JsonAIParams) => Promise<JsonAIResult> | JsonAIResult) | null = null;
/** Tests only: answer every JSON AI call with this function (null restores the real providers). */
export function setJsonAIForTests(fn: typeof testOverride): void {
  testOverride = fn;
}

export async function runConfiguredJsonAI(params: {
  provider?: AIProviderMode;
  geminiKey?: string;
  geminiModel?: string;
  anthropicKey?: string;
  anthropicModel?: string;
  systemPrompt: string;
  userPrompt: string;
  imageBase64?: string;
  maxTokens?: number;
  fast?: boolean;
  timeoutMs?: number;
  /** Add the school's memory to the system prompt (default true). */
  memory?: boolean;
}): Promise<{ raw: Record<string, unknown>; providerUsed: string } | null> {
  if (testOverride) return testOverride(params);
  const envStatus = getEnvAIStatus();
  const geminiKey = params.geminiKey?.trim() || process.env.GEMINI_API_KEY?.trim() || '';
  const anthropicKey = params.anthropicKey?.trim() || process.env.ANTHROPIC_API_KEY?.trim() || '';
  const geminiModel = params.geminiModel?.trim() || envStatus.defaultGeminiModel;
  const anthropicModel = params.anthropicModel?.trim() || envStatus.defaultAnthropicModel;
  const mode = params.provider || 'auto';
  const maxTokens = params.maxTokens || 8192;
  // Every call starts with Lumina's core rules, then the feature's own prompt, then what Lumina
  // remembers about this school that fits the request.
  const memory = params.memory === false || mode === 'demo' ? '' : memoryBlockFor(currentAIContext(), params.userPrompt);
  const systemPrompt = withCorePrompt(params.systemPrompt) + memory + languageInstruction(currentAIContext()?.language);

  const callGemini = async () => {
    const raw = await generateWithGemini({
      apiKey: geminiKey,
      model: geminiModel,
      systemPrompt,
      userPrompt: params.userPrompt,
      imageBase64: params.imageBase64,
      maxOutputTokens: maxTokens,
    });
    return { raw, providerUsed: `Google Gemini (${geminiModel})` };
  };

  const callAnthropic = async () => {
    const raw = await generateWithAnthropic({
      apiKey: anthropicKey,
      model: anthropicModel,
      systemPrompt,
      userPrompt: params.userPrompt,
      imageBase64: params.imageBase64,
      maxTokens,
      fast: params.fast,
      timeoutMs: params.timeoutMs,
    });
    return { raw, providerUsed: `Anthropic Claude (${anthropicModel})` };
  };

  if (mode === 'demo') return null;

  // Server-paid calls count against the school's daily allowance; a teacher's own key does not.
  const willUseGemini = mode === 'gemini' || (mode === 'auto' && Boolean(geminiKey));
  const usesServerKey = willUseGemini
    ? Boolean(geminiKey) && !params.geminiKey?.trim()
    : Boolean(anthropicKey) && !params.anthropicKey?.trim();
  if (usesServerKey) chargeAICall(unitsForCall(params.fast));

  if (mode === 'gemini') {
    if (!geminiKey) throw new Error('Google Gemini is selected, but no Gemini API key is configured.');
    return await callGemini();
  }

  if (mode === 'anthropic') {
    if (!anthropicKey) throw new Error('Anthropic Claude is selected, but no Anthropic API key is configured.');
    return await callAnthropic();
  }

  if (geminiKey) {
    try {
      return await callGemini();
    } catch (err) {
      if (anthropicKey) return await callAnthropic();
      throw err;
    }
  }

  if (anthropicKey) {
    return await callAnthropic();
  }

  return null;
}
