import { isTrackedAction } from '@shared/actionAck';

/**
 * Phase 20: which Lumina operation a change belongs to.
 *
 * Before, every change sent while any Lumina step was open got that step's ack id, so a teacher
 * dragging a sticky note while Lumina wrote a formula made the formula's proof depend on the drag.
 * Now a change is tagged only when it is sent *while the step's own code runs*: synchronously
 * inside `run(op, fn)`, or later from a callback the step bound with `bind(fn)` (a timer, a
 * promise). Manual edits happen in their own event handlers and are never tagged.
 */
export interface OperationTag {
  ackId: string;
  operationId: string;
}

export class OperationTracker {
  private current: string | null = null;
  private open = new Map<string, string[]>();
  private seq = 0;

  /** Opens an operation; the returned function closes it and gives the ack ids it sent. */
  begin(operationId: string): () => string[] {
    const ids: string[] = [];
    this.open.set(operationId, ids);
    return () => {
      if (this.open.get(operationId) === ids) this.open.delete(operationId);
      return ids;
    };
  }

  /** Runs the operation's own code: whatever it sends meanwhile is tagged with it. */
  run<T>(operationId: string, fn: () => T): T {
    const prev = this.current;
    this.current = operationId;
    try {
      return fn();
    } finally {
      this.current = prev;
    }
  }

  /** Keeps a later callback (a timer, a promise) inside the operation that created it. */
  bind<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
    const op = this.current;
    if (!op) return fn;
    return (...args: A) => this.run(op, () => fn(...args));
  }

  /** The operation running right now, if any. */
  get active(): string | null {
    return this.current;
  }

  /** The tag for a message being sent now, or null when it belongs to no open operation. */
  tag(type: string): OperationTag | null {
    const op = this.current;
    if (!op || !isTrackedAction(type)) return null;
    const ids = this.open.get(op);
    if (!ids) return null;
    const ackId = `a${++this.seq}`;
    ids.push(ackId);
    return { ackId, operationId: op };
  }
}
