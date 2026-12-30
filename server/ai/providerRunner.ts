import { AIProviderMode, AIProviderStatus } from '../../shared/types';
import { generateWithAnthropic, siteKeyRejected } from './anthropicClient';
import { generateWithGemini } from './geminiClient';
import { AIBudgetExceededError, chargeAICall, currentAIContext, unitsForCall } from '../aiContext';
import { memoryBlockFor } from '../schoolMemory';
import { languageInstruction, withCorePrompt } from '../prompts';
import { combineSignals, currentAbortSignal } from './abortScope';
import { passing } from './errors';
import { GarbledReplyError } from './jsonHelper';
import type { JsonSchema } from './jsonSchema';
import { lessonInstruction } from './lessonPrompt';

export function getEnvAIStatus(): AIProviderStatus {
  return {
    geminiConfiguredInEnv: Boolean(process.env.GEMINI_API_KEY?.trim()),
    anthropicConfiguredInEnv: Boolean(process.env.ANTHROPIC_API_KEY?.trim()),
    ...(siteKeyRejected() ? { anthropicKeyRejected: true } : {}),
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
  /** Not `fast`: the model thinks first, at low effort. */
  brief?: boolean;
  timeoutMs?: number;
  /** Stops the call early (the command was cancelled). The current abort scope is used when not given. */
  signal?: AbortSignal;
  /** Add the school's memory to the system prompt (default true). */
  memory?: boolean;
  /** Holds the reply to this form where the provider can (Claude); the prompt must still ask for it. */
  schema?: JsonSchema;
}): Promise<{ raw: Record<string, unknown>; providerUsed: string } | null> {
  // The caller's signal (or the command's, from the abort scope) and this call's own timeout.
  const cancel = params.signal ?? currentAbortSignal();
  if (cancel?.aborted) throw cancel.reason ?? new DOMException('Cancelled', 'AbortError');
  if (testOverride) return testOverride({ ...params, signal: cancel });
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
  const systemPrompt = withCorePrompt(params.systemPrompt) + memory + languageInstruction(currentAIContext()?.language) + lessonInstruction(currentAIContext()?.lesson);

  // A garbled reply, a lost connection or passing trouble of the provider: asked once more, inside the same
  // time limit. Not after a long wait, which would be doubled, nor when the other provider can answer instead.
  const startedAt = Date.now();
  const once = async (call: (signal: AbortSignal | undefined) => Promise<Record<string, unknown>>, otherReady = false) => {
    try {
      return await call(combineSignals(cancel, params.timeoutMs));
    } catch (err) {
      const again = passing(err) && !otherReady, spent = Date.now() - startedAt, pause = again ? 400 : 0;
      const left = params.timeoutMs ? params.timeoutMs - spent - pause : undefined;
      if (!(err instanceof GarbledReplyError || (again && spent < 20_000)) || cancel?.aborted || (left !== undefined && left < 800)) throw err;
      // The shape only, never the text: enough to teach extractJsonObject the slip.
      console.warn(`[ai] ${again ? 'no answer' : 'garbled reply'}, asking once more. ${(err as Error).message}`);
      if (pause) await new Promise((go) => setTimeout(go, pause));
      if (cancel?.aborted) throw cancel.reason;
      return await call(combineSignals(cancel, left));
    }
  };

  // Calls with the site's key count against the school's daily allowance; those with somebody's own key do
  // not. Decided where the key is used: a key of their own that fails must not lead to an uncounted call.
  let charged = false;
  const charge = (ownKey: string | undefined) => {
    if (ownKey?.trim() || charged) return;
    chargeAICall(unitsForCall(params.fast));
    charged = true;
  };

  const callGemini = async () => {
    charge(params.geminiKey);
    const raw = await once((signal) => generateWithGemini({
      apiKey: geminiKey,
      model: geminiModel,
      systemPrompt,
      userPrompt: params.userPrompt,
      imageBase64: params.imageBase64,
      maxOutputTokens: maxTokens,
      signal,
    }), mode === 'auto' && Boolean(anthropicKey));
    return { raw, providerUsed: `Google Gemini (${geminiModel})` };
  };

  const callAnthropic = async () => {
    charge(params.anthropicKey);
    const raw = await once((signal) => generateWithAnthropic({
      apiKey: anthropicKey,
      model: anthropicModel,
      systemPrompt,
      userPrompt: params.userPrompt,
      imageBase64: params.imageBase64,
      maxTokens,
      fast: params.fast,
      brief: params.brief,
      signal,
      schema: params.schema,
    }));
    return { raw, providerUsed: `Anthropic Claude (${anthropicModel})` };
  };

  if (mode === 'demo') return null;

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
      // Today's allowance is used up on either provider.
      if (err instanceof AIBudgetExceededError) throw err;
      // A cancelled command stays cancelled: no second try on the other provider.
      if (anthropicKey && !cancel?.aborted) return await callAnthropic();
      throw err;
    }
  }

  if (anthropicKey) {
    return await callAnthropic();
  }

  return null;
}
