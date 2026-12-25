import { AIProviderError, askProvider, refused } from './errors';
import { extractJsonObject, stripDataUrlPrefix } from './jsonHelper';

export async function generateWithGemini(params: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  imageBase64?: string;
  maxOutputTokens?: number;
  thinkingLevel?: 'low' | 'medium' | 'high';
  /** Ends the request (timeout or cancelled command). */
  signal?: AbortSignal;
}): Promise<Record<string, unknown>> {
  const {
    apiKey,
    model,
    systemPrompt,
    userPrompt,
    imageBase64,
    maxOutputTokens = 8192,
    thinkingLevel,
  } = params;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const parts: Array<Record<string, unknown>> = [];
  if (imageBase64) {
    const { mimeType, base64 } = stripDataUrlPrefix(imageBase64);
    parts.push({
      inline_data: {
        mime_type: mimeType,
        data: base64,
      },
    });
  }
  parts.push({ text: userPrompt });

  const isGen4 = /^gemini-4/i.test(model);
  const isGen3OrNewer = /^gemini-[34]/i.test(model);
  const effectiveMaxOutputTokens = isGen4
    ? Math.max(maxOutputTokens, 16384)
    : isGen3OrNewer
      ? Math.max(maxOutputTokens, 8192)
      : maxOutputTokens;

  const generationConfig: Record<string, unknown> = {
    maxOutputTokens: effectiveMaxOutputTokens,
    responseMimeType: 'application/json',
  };
  if (isGen3OrNewer && thinkingLevel) {
    generationConfig.thinkingConfig = { thinkingLevel };
  }

  const response = await askProvider<{
    error?: { message?: string };
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string; thought?: boolean }> };
    }>;
  }>(endpoint, {
    method: 'POST',
    signal: params.signal,
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      system_instruction: {
        parts: [{ text: systemPrompt }],
      },
      contents: [
        {
          role: 'user',
          parts,
        },
      ],
      generationConfig,
    }),
  });

  const { data } = response;

  if (!response.ok) {
    throw refused(response.status, data.error?.message || `Gemini API returned HTTP ${response.status}`, apiKey === process.env.GEMINI_API_KEY?.trim());
  }

  const text =
    data.candidates?.[0]?.content?.parts
      ?.filter((p) => !p.thought)
      .map((p) => p.text || '')
      .join('') || '';
  if (!text) {
    throw new AIProviderError('Gemini API returned an empty response.');
  }

  return extractJsonObject(text);
}

export async function testGeminiConnection(apiKey: string, model: string): Promise<{ ok: boolean; message: string }> {
  try {
    const res = await generateWithGemini({
      apiKey,
      model,
      systemPrompt: 'Respond with valid JSON only: {"status":"ok"}',
      userPrompt: 'Ping',
      maxOutputTokens: 1024,
      thinkingLevel: 'low',
    });
    if (res.status === 'ok' || Object.keys(res).length > 0) {
      return { ok: true, message: `Connected cleanly to ${model}` };
    }
    return { ok: true, message: `Connected to ${model}` };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Gemini connection failed',
    };
  }
}
