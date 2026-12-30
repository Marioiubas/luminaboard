import type { BoardElement } from '@shared/types';

/**
 * Undo and redo for a slide. The history is read off the board itself: whatever changes the items of a
 * slide (the teacher's pen, a drag, Lumina, a student with the chalk) is seen as a difference and kept as
 * one step. Undoing a step puts its items back as they were; it does not matter who made it.
 */

/** What one item was and became; undefined = it was not there. */
interface Change {
  id: string;
  before?: BoardElement;
  after?: BoardElement;
}
interface Step {
  changes: Change[];
  at: number;
}
/** What to send to the board. */
export interface HistoryOps {
  put: BoardElement[];
  remove: string[];
}
interface PageHistory {
  last: Map<string, BoardElement>;
  undo: Step[];
  redo: Step[];
  /** What undo and redo have sent and not yet seen: arriving, it is no new step. */
  awaited: Map<string, Array<BoardElement | undefined>>;
}

const MAX_STEPS = 100;
/** Changes that arrive together are one step (a page of notes, a graph with its formula). */
const TOGETHER_MS = 250;
/** How long a spoken "undo" waits for its changes to arrive; once they have, what follows is new. */
const UNDOING_MS = 3000;
/** On a slow computer the items of one change arrive one by one: how long the next may take. A later drag is a step of its own. */
const BATCH_MS = 3000;

function same(a: BoardElement | undefined, b: BoardElement | undefined): boolean {
  if (a === b) return true;
  if (!a || !b || a.kind !== b.kind || a.createdAt !== b.createdAt) return false;
  const [x, y] = [a, b] as unknown as Array<Record<string, unknown>>;
  const keys = new Set([...Object.keys(x), ...Object.keys(y)]);
  for (const k of keys) {
    if (x[k] === y[k]) continue;
    if (typeof x[k] !== 'object' || typeof y[k] !== 'object' || JSON.stringify(x[k]) !== JSON.stringify(y[k])) return false;
  }
  return true;
}

export class BoardHistory {
  private pages = new Map<string, PageHistory>();
  private batchIds = new Set<string>();
  private batchStep: Step | null = null;
  private undoingUntil = 0;
  /** The items of the step that is being taken back and have not been seen yet, and the step they make for redo. */
  private takingBack: { ids: Set<string>; step: Step } | null = null;

  private page(pageId: string): PageHistory | undefined {
    return this.pages.get(pageId);
  }

  /** These items are about to change together: one step, however they arrive. */
  batch(ids: string[]): void {
    this.batchIds = new Set(ids);
    this.batchStep = null;
    this.undoingUntil = 0;
    this.takingBack = null;
  }

  /** What changes next takes something back (Lumina's own undo): it goes to redo, not to undo. */
  undoing(now = Date.now()): void {
    this.undoingUntil = now + UNDOING_MS;
    this.takingBack = null;
  }

  /** Looks at the slide as it is now and keeps what changed since the last look. */
  see(pageId: string, elements: BoardElement[], now = Date.now()): void {
    const next = new Map(elements.map((el) => [el.id, el]));
    const page = this.page(pageId);
    if (!page) {
      this.pages.set(pageId, { last: next, undo: [], redo: [], awaited: new Map() });
      return;
    }
    const changes: Change[] = [];
    for (const id of new Set([...page.last.keys(), ...next.keys()])) {
      const [before, after] = [page.last.get(id), next.get(id)];
      if (same(before, after)) continue;
      const awaited = page.awaited.get(id);
      const hit = awaited ? awaited.findIndex((el) => same(el, after)) : -1;
      if (awaited && hit >= 0) {
        if (hit === awaited.length - 1) page.awaited.delete(id);
        else page.awaited.set(id, awaited.slice(hit + 1));
        continue;
      }
      changes.push({ id, before, after });
    }
    page.last = next;
    if (!changes.length) return;

    // An item nobody has seen before is drawn now, not taken back.
    const isNew = (c: Change) => !c.before && !page.undo.some((s) => s.changes.some((k) => k.id === c.id));
    const late = this.takingBack && changes.every((c) => this.takingBack!.ids.has(c.id)) && page.redo[page.redo.length - 1] === this.takingBack.step && now - this.takingBack.step.at < UNDOING_MS;
    if (late || (now < this.undoingUntil && !changes.every(isNew))) {
      this.undoingUntil = Math.min(this.undoingUntil, now + TOGETHER_MS);
      const back = { at: now, changes: changes.map((c) => ({ id: c.id, before: c.after, after: c.before })) };
      const top = page.redo[page.redo.length - 1];
      if (top && (late || now - top.at < TOGETHER_MS)) this.merge(back, top, true);
      else page.redo.push(back);
      const ids = new Set(changes.map((c) => c.id));
      const made = page.undo[page.undo.length - 1];
      if (late) for (const id of ids) this.takingBack!.ids.delete(id);
      else if (made?.changes.some((c) => ids.has(c.id))) this.takingBack = { ids: new Set(made.changes.map((c) => c.id).filter((id) => !ids.has(id))), step: page.redo[page.redo.length - 1] };
      if (made && made.changes.some((c) => ids.has(c.id))) {
        made.changes = made.changes.filter((c) => !ids.has(c.id));
        if (!made.changes.length) page.undo.pop();
      }
      return;
    }

    // Something new on the slide: an "undo" that changed no item here (slides put back in order) is over, and what follows is work.
    if (changes.some((c) => c.after)) this.undoingUntil = 0;
    page.redo = [];
    const top = page.undo[page.undo.length - 1];
    const inBatch = changes.every((c) => this.batchIds.has(c.id));
    const isStroke = changes.length === 1 && changes[0].after?.kind === 'stroke' && !changes[0].before;
    const together = inBatch ? Boolean(top) && top === this.batchStep && now - top!.at < BATCH_MS : Boolean(top) && !isStroke && now - top!.at < TOGETHER_MS && top !== this.batchStep;
    if (top && together) {
      this.merge({ at: now, changes }, top, false);
      if (!top.changes.length) page.undo.pop();
      return;
    }
    const step = { at: now, changes };
    if (inBatch) this.batchStep = step;
    page.undo.push(step);
    if (page.undo.length > MAX_STEPS) page.undo.shift();
  }

  /** Adds later changes to a step: each item keeps its first "before" and gets the last "after". */
  private merge(more: Step, into: Step, reversed: boolean): void {
    for (const c of more.changes) {
      const known = into.changes.find((k) => k.id === c.id);
      if (!known) into.changes.push(c);
      else if (reversed) known.before = c.before;
      else known.after = c.after;
    }
    into.changes = into.changes.filter((c) => !same(c.before, c.after));
    into.at = more.at;
  }

  canUndo(pageId: string): boolean {
    return Boolean(this.page(pageId)?.undo.length);
  }

  canRedo(pageId: string): boolean {
    return Boolean(this.page(pageId)?.redo.length);
  }

  undo(pageId: string): HistoryOps | null {
    return this.turn(pageId, 'undo');
  }

  redo(pageId: string): HistoryOps | null {
    return this.turn(pageId, 'redo');
  }

  private turn(pageId: string, way: 'undo' | 'redo'): HistoryOps | null {
    const page = this.page(pageId);
    const step = page?.[way].pop();
    if (!page || !step) return null;
    this.undoingUntil = 0;
    this.takingBack = null;
    page[way === 'undo' ? 'redo' : 'undo'].push({ ...step, at: 0 });
    const ops: HistoryOps = { put: [], remove: [] };
    for (const c of step.changes) {
      const goal = way === 'undo' ? c.before : c.after;
      if (goal) ops.put.push(goal);
      else ops.remove.push(c.id);
      page.awaited.set(c.id, [...(page.awaited.get(c.id) || []), goal]);
    }
    return ops;
  }
}
