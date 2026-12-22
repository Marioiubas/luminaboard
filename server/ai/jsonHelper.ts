export function stripDataUrlPrefix(dataUrl: string): { mimeType: string; base64: string } {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (match) {
    return { mimeType: match[1], base64: match[2] };
  }
  return { mimeType: 'image/png', base64: dataUrl };
}

/** The AI answered, but not with readable JSON (about 1 reply in 100). Asking again nearly always works. */
export class GarbledReplyError extends Error {
  constructor(detail: string) {
    super(`Model response did not contain valid JSON. ${detail}`.trim());
    this.name = 'GarbledReplyError';
  }
}

export function extractJsonObject(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  // Remove markdown code fences if present
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;

  try {
    return repairLatexEscapes(JSON.parse(candidate)) as Record<string, unknown>;
  } catch {
    // Fallback: slice between first '{' and last '}'
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start >= 0 && end > start) {
      const sliced = candidate.slice(start, end + 1);
      try {
        return repairLatexEscapes(JSON.parse(sliced)) as Record<string, unknown>;
      } catch (err) {
        const mended = mendObjectKeys(sliced);
        if (mended) {
          try {
            return repairLatexEscapes(JSON.parse(mended)) as Record<string, unknown>;
          } catch {
            // Broken in another way too: reported below.
          }
        }
        throw new GarbledReplyError(`${err instanceof Error ? err.message.replace(/"[^"]*"\.*/g, '…') : ''} Shape: ${jsonShape(sliced)}`);
      }
    }
    throw new GarbledReplyError('');
  }
}

const JSON_TOKEN = /"(?:\\[\s\S]|[^"\\])*"|[{}[\],:]|[^\s"{}[\],:]+/g;

/**
 * One slip the voice planner makes again and again on the same command, so asking twice doesn't
 * help: a value without its name inside an object ({"steps":[…],"I'm deleting it"} for
 * "say":"…", {"write_on_board","text":…} for "kind":"…"), or a name without its colon. The lone
 * value is dropped, or becomes the step's "kind" when it reads like a tool name; every plan is
 * checked against the tool list afterwards. Null when there is nothing of the sort to mend.
 */
function mendObjectKeys(text: string): string | null {
  const tokens = text.match(JSON_TOKEN) || [];
  const open: string[] = [];
  const out: string[] = [];
  let mended = false;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const before = out[out.length - 1];
    const isKey = open[open.length - 1] === '{' && t[0] === '"' && (before === '{' || before === ',');
    const next = tokens[i + 1];
    if (isKey && next !== ':') {
      if (next === ',' || next === '}') {
        mended = true;
        if (/^"[a-z]+(?:_[a-z]+)+"$/.test(t) && before === '{') out.push('"kind"', ':', t);
        else if (next === ',') i++;
        else if (before === ',') out.pop();
        continue;
      }
      if (next?.[0] === '"') {
        mended = true;
        out.push(t, ':');
        continue;
      }
      return null;
    }
    if (t === '{' || t === '[') open.push(t);
    else if (t === '}' || t === ']') open.pop();
    out.push(t);
  }
  return mended ? out.join('') : null;
}

/** The reply's structure for the log, without what it says: names of fields stay, values are lengths. */
function jsonShape(text: string): string {
  const tokens = text.match(JSON_TOKEN) || [];
  return tokens
    .map((t, i) => (t[0] === '"' ? (/^"[a-zA-Z_]{1,24}"$/.test(t) && tokens[i + 1] === ':' ? t : `"<${t.length - 2}>"`) : /^[{}[\],:]$/.test(t) ? t : '<…>'))
    .join('')
    .slice(0, 400);
}

/**
 * In JSON, "\frac" with a single backslash is a form feed followed by "rac", "\times" a tab,
 * "\beta" a backspace, "\neq" a newline. Models sometimes forget to double the backslash in
 * LaTeX, so after parsing we turn those control characters back into the LaTeX commands they
 * came from. Real newlines are kept: only known command names directly after one are repaired.
 */
const LATEX_AFTER_ESCAPE: Record<string, string> = {
  '\f': 'frac|forall|flat',
  '\b': 'beta|bar|bf|binom|begin|bigl|bigr|big|bmod|boldsymbol|bot|bullet',
  '\t': 'times|theta|tau|text|textbf|tfrac|tan|tanh|to|top|tilde|triangle|therefore',
  '\r': 'right|rightarrow|rho|rm|rangle|rceil|rfloor',
  '\n': 'neq|nabla|nu|not|neg|nexists',
};
const REPAIRS = Object.entries(LATEX_AFTER_ESCAPE).map(([ch, cmds]) => {
  // The escape ate the command's first letter: after a tab, "\\times" reads "imes".
  const rest = cmds.split('|').map((c) => c.slice(1)).sort((a, b) => b.length - a.length);
  return [new RegExp(`${ch}(${rest.join('|')})(?![a-zA-Z])`, 'g'), ch] as const;
});

export function repairLatexEscapes<T>(value: T): T {
  if (typeof value === 'string') {
    let s: string = value;
    // A form feed or backspace never belongs in classroom text: always a lost backslash.
    s = s.replace(/\f/g, '\\f').replace(/\x08/g, '\\b');
    for (const [re, ch] of REPAIRS) {
      if (ch === '\f' || ch === '\b') continue;
      const letter = ch === '\t' ? 't' : ch === '\r' ? 'r' : 'n';
      s = s.replace(re, (_m, rest) => `\\${letter}${rest}`);
    }
    return s as unknown as T;
  }
  if (Array.isArray(value)) return value.map((v) => repairLatexEscapes(v)) as unknown as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = repairLatexEscapes(v);
    return out as T;
  }
  return value;
}
