import { extractJsonObject, stripDataUrlPrefix } from './jsonHelper';

export async function generateWithAnthropic(params: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  imageBase64?: string;
  maxTokens?: number;
}): Promise<Record<string, unknown>> {
  const { apiKey, model, systemPrompt, userPrompt, imageBase64, maxTokens = 8192 } = params;
  const effectiveMaxTokens =
    maxTokens <= 512 ? maxTokens : Math.min(16384, Math.ceil(maxTokens * 1.35));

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

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      'anthropic-version': '2026-10-21',
    },
    body: JSON.stringify({
      model,
      max_tokens: effectiveMaxTokens,
      system: systemPrompt,
      messages: [
        {
          role: 'user',
          content,
        },
      ],
    }),
  });

  const data = (await response.json()) as {
    error?: { message?: string };
    content?: Array<{ type: string; text?: string }>;
  };

  if (!response.ok) {
    throw new Error(data.error?.message || `Anthropic API returned HTTP ${response.status}`);
  }

  const text = data.content
    ?.filter((block) => block.type === 'text')
    .map((block) => block.text || '')
    .join('\n') || '';

  if (!text) {
    throw new Error('Anthropic API returned an empty response.');
  }

  return extractJsonObject(text);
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
