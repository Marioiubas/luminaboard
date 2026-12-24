/** The mistakes several students of a class made alike, for the teacher who will talk about them. */
import type { ExamAnswers, ExamQuestion, ExamResult } from './types';

export interface CommonMistake {
  /** The number of the question on the paper. */
  item: string;
  ask: string;
  /** slip: what probably went wrong. chose: the wrong option they picked. line: a statement they judged wrongly. */
  kind: 'slip' | 'chose' | 'line';
  text: string;
  n: number;
  of: number;
}

/** Made by at least `least` students, the most common first. */
export function commonMistakes(questions: ExamQuestion[], sheets: Array<{ answers: ExamAnswers; result: ExamResult }>, least = 2): CommonMistake[] {
  const items = new Map(questions.flatMap((q) => q.items).map((i, order) => [i.id, { i, order }]));
  const found = new Map<string, CommonMistake>();
  const add = (item: string, kind: CommonMistake['kind'], text: string) => {
    const key = [item, kind, text].join('\n');
    const m = found.get(key) ?? { item, ask: items.get(item)!.i.ask, kind, text, n: 0, of: sheets.length };
    m.n++;
    found.set(key, m);
  };
  for (const s of sheets) for (const m of s.result.marks) {
    const item = items.get(m.id)?.i;
    if (!item || m.state === 'right' || m.state === 'blank' || m.state === 'hand') continue;
    const said = s.answers[m.id];
    if (m.slip) add(m.id, 'slip', m.slip);
    else if (item.kind === 'choice' && typeof said === 'number' && item.options?.[said]) add(m.id, 'chose', item.options[said]);
    else if (item.kind === 'truth' && Array.isArray(said)) item.statements?.forEach((text, i) => { if (m.lines?.[i] === false && typeof said[i] === 'number') add(m.id, 'line', text); });
  }
  return [...found.values()].filter((m) => m.n >= least).sort((a, b) => b.n - a.n || items.get(a.item)!.order - items.get(b.item)!.order);
}
