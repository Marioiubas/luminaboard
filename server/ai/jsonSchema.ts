/** The part of JSON Schema that the providers hold a reply to. Every field is required, in the order written. */
export type JsonSchema =
  | { type: 'string'; enum?: string[] }
  | { type: 'integer' | 'boolean' }
  | { type: 'array'; items: JsonSchema }
  | { type: 'object'; properties: Record<string, JsonSchema>; required: string[]; additionalProperties: false };

export const text = (oneOf?: string[]): JsonSchema => ({ type: 'string', ...(oneOf ? { enum: oneOf } : {}) });
export const whole: JsonSchema = { type: 'integer' };
export const yesNo: JsonSchema = { type: 'boolean' };
export const list = (items: JsonSchema): JsonSchema => ({ type: 'array', items });
export const fields = (properties: Record<string, JsonSchema>): JsonSchema => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
