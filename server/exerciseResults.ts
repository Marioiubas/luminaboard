import { exercise, markAnswer, markGoal, type Lang } from '../shared/lab/exercises';
import type { ExerciseTally, PinnedWidget, SyncedState } from '../shared/types';

/**
 * How the class is doing on the exercise of an experiment that is on the board. The server marks
 * each answer itself, with the same code the student's screen uses, and the teacher is told only
 * how many answered, how many got it right and what usually went wrong. Practice, not a grade: it is
 * kept with the running lesson and forgotten when another exercise starts.
 */
interface Mine { tries: number; right: boolean; say?: string }
interface Sheet { key: string; students: Map<string, Mine> }

const MOST_TRIES = 200;

export class ExerciseResults {
  private rooms = new Map<string, Map<string, Sheet>>();

  /** Marks what a student sent. Undefined when it is not about the exercise that is on now. */
  answer(room: string, widget: PinnedWidget | undefined, state: SyncedState | undefined, clientId: string, lang: Lang, a: { key: string; text?: string; state?: SyncedState }): ExerciseTally | undefined {
    const lab = widget?.widgetKind?.startsWith('lab:') ? widget.widgetKind.slice(4) : '';
    if (!lab || !state || state._ex !== a.key) return undefined;
    const e = exercise(a.key, lab, lang, state);
    if (!e) return undefined;
    const v = e.kind === 'goal' ? markGoal(a.key, lab, lang, { ...a.state, ...(typeof state.spec === 'string' ? { spec: state.spec } : {}) }) : markAnswer(a.key, lab, lang, a.text ?? '', state);
    if (v.is === 'unread') return undefined;
    let sheets = this.rooms.get(room);
    if (!sheets) this.rooms.set(room, (sheets = new Map()));
    let sheet = sheets.get(widget!.artifactId);
    if (!sheet || sheet.key !== a.key) sheets.set(widget!.artifactId, (sheet = { key: a.key, students: new Map() }));
    const mine = sheet.students.get(clientId) ?? { tries: 0, right: false };
    if (mine.tries >= MOST_TRIES) return undefined;
    mine.tries++;
    // Once right, it stays right.
    if (v.is === 'right') Object.assign(mine, { right: true, say: undefined });
    else if (!mine.right) mine.say = v.is === 'wrong' ? v.say : undefined;
    sheet.students.set(clientId, mine);
    return this.tally(room, widget!.artifactId);
  }

  private tally(room: string, artifactId: string): ExerciseTally | undefined {
    const sheet = this.rooms.get(room)?.get(artifactId);
    if (!sheet) return undefined;
    const all = [...sheet.students.values()], slips = new Map<string, number>();
    for (const m of all) if (!m.right && m.say) slips.set(m.say, (slips.get(m.say) ?? 0) + 1);
    return {
      artifactId,
      key: sheet.key,
      tried: all.length,
      right: all.filter((m) => m.right).length,
      slips: [...slips].map(([say, n]) => ({ say, n })).sort((x, y) => y.n - x.n).slice(0, 3),
    };
  }

  /** For a teacher's screen that joins or comes back. */
  all(room: string): ExerciseTally[] {
    return [...(this.rooms.get(room)?.keys() ?? [])].flatMap((id) => this.tally(room, id) ?? []);
  }
  forget(room: string): void { this.rooms.delete(room); }
}
export const exerciseResults = new ExerciseResults();
