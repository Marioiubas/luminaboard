import { extractJsonObject, stripDataUrlPrefix } from './jsonHelper';
import { combineSignals } from './abortScope';
import type { JsonSchema } from './jsonSchema';
import { AIKeyRejectedError, AIProviderError, askProvider, refused } from './errors';

export { AIKeyRejectedError };

/**
 * Request settings that cut response time on models that support them. Haiku 5.5 may run with
 * thinking off (allowed at effort "high" or below); newer Opus/Sonnet/Fable models keep thinking
 * on but at low effort. Older models get nothing extra, because they reject these fields.
 */
export function fastRequestOptions(model: string): Record<string, unknown> {
  const id = model.toLowerCase();
  if (/haiku-5/.test(id)) {
    return { thinking: { type: 'disabled' }, output_config: { effort: 'low' } };
  }
  if (/(opus-5|sonnet-5|fable|mythos|opus-4-[78])/.test(id)) {
    return { output_config: { effort: 'low' } };
  }
  return {};
}

/** Thinks first, but not for long: a teacher waits for it in front of the class. The default effort took too long half of the time. */
export const briefThinking = (model: string): Record<string, unknown> =>
  /(?:haiku-5|opus-5|sonnet-5|fable|mythos|opus-4-[78])/i.test(model) ? { output_config: { effort: 'low' } } : {};

/** Models whose replies the API can hold to a JSON schema (4.5 and later). */
const holdsTo = (model: string): boolean => /(?:opus|sonnet|haiku)-(?:4-[5-9]|[5-9])|fable|mythos/i.test(model);

/** Whether the key of the site was refused the last time it was used. */
let siteKeyRefused = false;
export const siteKeyRejected = (): boolean => siteKeyRefused;
function answered(apiKey: string, status: number): void {
  const ofSite = apiKey === process.env.ANTHROPIC_API_KEY?.trim();
  if (ofSite) {
    if (status === 401 && !siteKeyRefused) console.error('[ai] The Anthropic key of this server is not accepted (401). Put a new one in ANTHROPIC_API_KEY.');
    siteKeyRefused = status === 401;
  }
  if (status === 401) throw refused(status, '', ofSite);
}
/** Asks for the list of models, which costs nothing, to learn at the start whether the key works. */
export async function checkSiteKey(): Promise<void> {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) return;
  const res = await fetch('https://api.anthropic.com/v1/models?limit=1', { headers: { Authorization: `Bearer ${apiKey}`, 'anthropic-version': '2026-10-21' }, signal: AbortSignal.timeout(10_000) });
  await res.body?.cancel();
  answered(apiKey, res.status);
}

/** Running totals of prompt-cache use, shown on /api/health so caching can be checked in production. */
export const anthropicCacheStats = { calls: 0, cachedCalls: 0, cacheReadTokens: 0, cacheWriteTokens: 0, uncachedTokens: 0 };

/**
 * The system prompt as a cached block. Lumina's prompts are long and identical across calls of one
 * kind, so after the first call the model reads them from cache, which cuts time to first token.
 * Fast calls (voice commands during a lesson) keep the entry for an hour, since a teacher may go
 * several minutes between commands; others use the default five minutes. Prompts under the
 * model's cacheable minimum are simply not cached, which the API handles without error.
 */
export function cachedSystem(systemPrompt: string, fast?: boolean): string | Array<Record<string, unknown>> {
  if (systemPrompt.length < 2000) return systemPrompt;
  return [
    {
      type: 'text',
      text: systemPrompt,
      cache_control: fast ? { type: 'ephemeral', ttl: '1h' } : { type: 'ephemeral' },
    },
  ];
}

/** Forms the API refused as too complex since the server started. */
const tooComplex = new WeakSet<object>();

export async function generateWithAnthropic(params: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  imageBase64?: string;
  maxTokens?: number;
  /** Lowest-latency settings for small, frequent calls (live notes, voice commands). */
  fast?: boolean;
  /** Not `fast`: it thinks, at low effort. */
  brief?: boolean;
  timeoutMs?: number;
  /** Ends the request (cancelled command); combined with timeoutMs when both are given. */
  signal?: AbortSignal;
  /** The API lets nothing else through: a reply that does not fit is not possible, only one that is cut. */
  schema?: JsonSchema;
}): Promise<Record<string, unknown>> {
  const { apiKey, model, systemPrompt, userPrompt, imageBase64, maxTokens = 8192, fast, timeoutMs } = params;

  const content: Array<Record<string, unknown>> = [];
  if (imageBase64) {
    const { mimeType, base64 } = stripDataUrlPrefix(imageBase64);
    const allowedMedia =
      mimeType === 'image/jpeg' ||
      mimeType === 'image/png' ||
      mimeType === 'image/gif' ||
      mimeType === 'image/webp'
        ? mimeType
        : 'image/png';
    content.push({
      type: 'image',
      source: {
        type: 'base64',
        media_type: allowedMedia,
        data: base64,
      },
    });
  }
  content.push({ type: 'text', text: userPrompt });
  const extra = fast ? fastRequestOptions(model) : params.brief ? briefThinking(model) : {};
  // Thinking counts towards the limit too: a practice test in Greek was cut off in the middle, every time.
  // A model that thinks gets room for both; what it does not use costs nothing.
  const thinks = holdsTo(model) && (extra.thinking as { type?: string } | undefined)?.type !== 'disabled';
  const effectiveMaxTokens = thinks ? 16384 : maxTokens <= 512 ? maxTokens : Math.min(16384, Math.ceil(maxTokens * 1.35));
  const schema = params.schema && holdsTo(model) && !tooComplex.has(params.schema) ? params.schema : undefined;

  const response = await askProvider<{
    error?: { message?: string };
    content?: Array<{ type: string; text?: string }>;
    stop_reason?: string;
    stop_details?: { category?: string | null } | null;
    usage?: { input_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number };
  }>('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      'anthropic-version': '2026-10-21',
    },
    signal: combineSignals(params.signal, timeoutMs),
    body: JSON.stringify({
      model,
      max_tokens: effectiveMaxTokens,
      ...extra,
      ...(schema ? { output_config: { ...(extra.output_config as object | undefined), format: { type: 'json_schema', schema } } } : {}),
      system: cachedSystem(systemPrompt, fast),
      messages: [
        {
          role: 'user',
          content,
        },
      ],
    }),
  });

  answered(apiKey, response.status);
  const { data } = response;
  if (data.usage) {
    const read = data.usage.cache_read_input_tokens || 0;
    anthropicCacheStats.calls += 1;
    if (read > 0) anthropicCacheStats.cachedCalls += 1;
    anthropicCacheStats.cacheReadTokens += read;
    anthropicCacheStats.cacheWriteTokens += data.usage.cache_creation_input_tokens || 0;
    anthropicCacheStats.uncachedTokens += data.usage.input_tokens || 0;
  }

  // Refused for the sake of the schema: the prompt asks for JSON too, so it is asked for as before.
  if (schema && response.status === 400 && /output_config|schema|format/i.test(data.error?.message ?? '')) {
    // A form that is too complex stays so: the next calls do not wait to hear it again.
    if (/too complex/i.test(data.error?.message ?? '')) tooComplex.add(schema);
    console.error(`[ai] The schema was refused, asking without it. ${data.error?.message} (${'properties' in schema ? Object.keys(schema.properties).join(', ') : 'list'})`);
    return generateWithAnthropic({ ...params, schema: undefined });
  }
  if (!response.ok) {
    throw refused(response.status, data.error?.message || `Anthropic API returned HTTP ${response.status}`, apiKey === process.env.ANTHROPIC_API_KEY?.trim());
  }

  // A declined request is an ordinary reply without text (or with half of one). Which kind it was says what to change.
  if (data.stop_reason === 'refusal') throw new AIProviderError(`Anthropic declined the request (${data.stop_details?.category ?? 'no category'}).`);

  const text = data.content
    ?.filter((block) => block.type === 'text')
    .map((block) => block.text || '')
    .join('\n') || '';

  if (!text) {
    throw new AIProviderError(`Anthropic API returned an empty response (${data.stop_reason ?? 'no stop reason'}).`);
  }

  try {
    return extractJsonObject(text);
  } catch (err) {
    // Cut off at the length limit: the same request would be cut off again.
    if (data.stop_reason === 'max_tokens') throw new Error('Lumina’s answer was too long and was cut off. Ask for something shorter.');
    throw err;
  }
}

export async function testAnthropicConnection(apiKey: string, model: string): Promise<{ ok: boolean; message: string }> {
  try {
    await generateWithAnthropic({
      apiKey,
      model,
      systemPrompt: 'Return valid JSON only: {"status":"ok"}',
      userPrompt: 'Ping',
      maxTokens: 256,
    });
    return { ok: true, message: `Connected cleanly to ${model}` };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Anthropic connection failed',
    };
  }
}
