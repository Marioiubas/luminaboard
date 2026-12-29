/** The part of JSON Schema that the providers hold a reply to. Every field is required, in the order written. */
export type JsonSchema =
  | { type: 'string'; enum?: string[] }
  | { type: 'integer' | 'boolean' }
  | { type: 'array'; items: JsonSchema }
  | { anyOf: JsonSchema[] }
  | { type: 'object'; properties: Record<string, JsonSchema>; required: string[]; additionalProperties: false };

export const text = (oneOf?: string[]): JsonSchema => ({ type: 'string', ...(oneOf ? { enum: oneOf } : {}) });
export const whole: JsonSchema = { type: 'integer' };
export const yesNo: JsonSchema = { type: 'boolean' };
export const list = (items: JsonSchema): JsonSchema => ({ type: 'array', items });
/** One of several forms (no field may be left out of a form: many optional fields make one the API refuses as too complex), each told apart by a field with a single allowed value. */
export const either = (...anyOf: JsonSchema[]): JsonSchema => ({ anyOf });
export const fields = (properties: Record<string, JsonSchema>): JsonSchema => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });

/** What a short answer is marked by, as `sanitizeRubric` reads it. An empty list: none. */
export const RUBRIC_FORM = list(fields({ describe: text(), points: whole, anyOf: list(text()) }));
/** A question with choices, as `readChoices` reads it. */
export const choiceForm = (types: string[]): JsonSchema => fields({ id: text(), type: text(types), prompt: text(), options: list(text()), correctIndex: whole, explanation: text() });
