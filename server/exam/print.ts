/**
 * What an approval stands for beyond the examples the teacher saw: many more of what the question
 * makes, how our marker treats a right and a wrong answer to it, and where the year's decision puts it.
 * When any of these changes, the approval no longer counts and the question is unread again.
 */
import { createHash } from 'node:crypto';
import { setImmediate as pause } from 'node:timers/promises';
import { examPlace } from '../../shared/exam/places';
import type { ExamAnswer } from '../../shared/exam/types';
import type { Key } from './kit';
import { markPaper, oneQuestion } from './paper';
import { exampleOf, textOf, type Desk } from './reviewDesk';

/** Far from the examples on the page. */
const FROM = 1000;
const MANY = 60;
const MARKED = 12;
const TURN = 12;

const written = (v: number) => String(Number(v.toPrecision(8))).replace('.', ',');
/** An answer that is right, or nearly, and one that is wrong. Programs are covered by their hidden inputs, in `textOf`. */
function tries(key: Key): ExamAnswer[] {
  switch (key.k) {
    case 'choice': return [key.right, key.right ? 0 : 1];
    case 'truth': return [key.right.map(Number), key.right.map((r) => Number(!r))];
    case 'match': return [key.right, [...key.right].reverse()];
    case 'number': return [written(key.v), written(key.v * 1.01), written(key.v * 2 + 1)];
    case 'numbers': return [key.v.map(written).join(' '), key.v.map((v) => written(v + 1)).join(' ')];
    case 'formula': return [key.src, `(${key.src})+1`];
    case 'set': return ['ℝ', 'x>1'];
    case 'words': return [key.want.map((w) => w[0]).join('\n'), key.want.map((w) => `${w[0]}x`).join('\n')];
    default: return [];
  }
}

const prints = new WeakMap<Desk, Map<string, Promise<string>>>();
/** Undefined when there is no such question. */
export function printOf(desk: Desk, id: string): Promise<string> | undefined {
  const where = (refs: Iterable<string>) => [...new Set(refs)].sort().map((ref) => { const p = examPlace(desk.subjectId, ref); return [ref, p?.title, p?.chapterTitle]; });
  const kept = prints.get(desk) ?? prints.set(desk, new Map()).get(desk)!;
  const had = kept.get(id);
  if (had) return had;
  const s = desk.statements.get(id), e = desk.questions.get(id);
  if (!s && !e) return undefined;
  const made = (async () => {
    const h = createHash('sha256');
    if (s) h.update(JSON.stringify(where([s.ref])));
    else {
      const refs = new Set<string>();
      let since = Date.now();
      for (let n = FROM; n < FROM + (e!.seeds.length === 1 ? MARKED : MANY); n++) {
        const q = exampleOf(e!, n);
        h.update(textOf(q));
        q.items.flatMap((m) => m.item.at).forEach((ref) => refs.add(ref));
        const p = n < FROM + MARKED ? oneQuestion(desk.subjectId, q, n, 1) : null;
        if (p) for (let i = 0; i < 3; i++) {
          const said = Object.fromEntries(Object.entries(p.keys).flatMap(([own, k]) => { const t = tries(k.key)[i]; return t === undefined ? [] : [[own, t]]; }));
          if (Object.keys(said).length) h.update(JSON.stringify(markPaper(p, said).marks.map((m) => [m.id, m.got, m.state])));
        }
        if (Date.now() - since > TURN) { await pause(); since = Date.now(); }
      }
      h.update(JSON.stringify(where(refs)));
    }
    return h.digest('base64url').slice(0, 16);
  })();
  kept.set(id, made);
  return made;
}
