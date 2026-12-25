/** A question with choices, as an AI wrote it. Used by everything that asks an AI for a quiz. */
import { currentAIContext } from '../aiContext';

/**
 * The choices and which one is right, or null when the question can't be marked: no right answer
 * given, one that isn't there, or two choices alike. Guessing would mark a right answer wrong.
 */
export function readChoices(q: Record<string, unknown>, max = 6): { options: string[]; correctIndex: number } | null {
  const given = Array.isArray(q.options) ? q.options.map((o) => (typeof o === 'string' || typeof o === 'number' || typeof o === 'boolean' ? String(o).trim() : '')) : [];
  const all = q.type === 'tf' && !given.some(Boolean) ? (currentAIContext()?.language === 'el' ? ['Σωστό', 'Λάθος'] : ['True', 'False']) : given;
  const at = typeof q.correctIndex === 'number' ? q.correctIndex : typeof q.correctIndex === 'string' && /^\s*\d+\s*$/.test(q.correctIndex) ? Number(q.correctIndex) : NaN;
  const right = Number.isInteger(at) ? all[at] : undefined;
  const filled = all.filter(Boolean);
  if (!right || filled.length < 2 || new Set(filled).size !== filled.length) return null;
  const options = filled.slice(0, max);
  // Too many choices: the right one stays.
  if (!options.includes(right)) options[max - 1] = right;
  return { options, correctIndex: options.indexOf(right) };
}

/** The question's text, or '' when there is none to ask. */
export const readPrompt = (q: Record<string, unknown>, max = 2000): string => (typeof q.prompt === 'string' ? q.prompt.trim().slice(0, max) : '');

/** Answers are kept by id, so two questions the AI gave the same id would share one answer. */
export function ownIds<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.map((item, i) => {
    const id = seen.has(item.id) ? `${item.id}-${i + 1}` : item.id;
    seen.add(id);
    return id === item.id ? item : { ...item, id };
  });
}
