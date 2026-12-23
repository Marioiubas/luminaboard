/**
 * Ιστορία Προσανατολισμού. The form follows the papers of 2025 and 2026: Α terms (15) and a closed question (10),
 * Β two questions of knowledge (15, 10), Γ and Δ sources with knowledge (25 each, in two halves).
 */
import { CRETE_PONTUS } from './historyD';
import { ECONOMY } from './historyA';
import { PARTIES } from './historyB';
import { REFUGEES } from './historyC';
import { historyBank, split, type Topic } from './historyKit';
import { SOURCES } from './historySources';
import type { Maker } from './kit';

export { split, type Topic };
export const TOPICS: Topic[] = [...ECONOMY, ...PARTIES, ...REFUGEES, ...CRETE_PONTUS];
const b = historyBank('history', TOPICS, SOURCES);

export const sourcesOf = b.sourcesOf;
export const HISTORY_TF = b.TF;
export const HISTORY: Record<'Α' | 'Β' | 'Γ' | 'Δ', Maker[]> = {
  Α: [{ id: 'history-A', marks: 25, at: b.every, make: (r) => { const closed = b.closed(r); return { items: [b.terms(b.apart(r, b.TERMS, 3)), closed] }; } }],
  Β: [{
    id: 'history-B', marks: 25, at: b.every,
    // Not on what Γ and Δ of the same paper ask.
    make: (r) => { const [x, y] = b.apart(r, b.OPEN, 2, r.paper ? sourcesOf(r.paper).flatMap((s) => s.at) : []); return { items: [b.open(x, 15), b.open(y, 10)] }; },
  }],
  Γ: [{ id: 'history-C', marks: 25, at: b.onSources, make: b.onSource(0) }],
  Δ: [{ id: 'history-D', marks: 25, at: b.onSources, make: b.onSource(1) }],
};
export const HISTORY_SINGLES = b.singles;
export const HISTORY_EXERCISES = b.exercises;
