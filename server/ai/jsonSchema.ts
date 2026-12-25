/** The part of JSON Schema that the providers hold a reply to. Every field is required, in the order written. */
export type JsonSchema =
  | { type: 'string'; enum?: string[] }
  | { type: 'object'; properties: Record<string, JsonSchema>; required: string[]; additionalProperties: false };

export const text = (oneOf?: string[]): JsonSchema => ({ type: 'string', ...(oneOf ? { enum: oneOf } : {}) });
export const fields = (properties: Record<string, JsonSchema>): JsonSchema => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
