import { summarizeAcks, type ActionAckResult } from '@shared/actionAck';

/**
 * Phase 20: Lumina's step execution, outside the TeacherView component.
 *
 * One routine runs a step as an operation and proves it: it opens the operation, runs the step's
 * code inside it, waits for the step's outcome (or its time limit, or a question to the teacher),
 * then checks the server's receipts for the changes that step sent. The screen decides what to
 * show; this module decides what happened.
 */
export type VoiceOutcome = 'done' | 'partial' | 'info' | 'error' | 'cancelled' | 'pending';

export interface OperationDeps {
  beginActionAcks: (operationId: string) => () => string[];
  runInOperation: <T>(operationId: string, fn: () => T) => T;
  waitForActionAcks: (ids: string[]) => Promise<Array<ActionAckResult | undefined>>;
  /** Where the step's executor reports its outcome (status, title). */
  outcomeWaiters: Map<string, (status: VoiceOutcome, title?: string) => void>;
  /** Where a step that asks the teacher first reports its question. */
  askWaiters?: Map<string, (question: string) => void>;
  /** How long a step may take before it counts as still pending. */
  limitMs: number;
}

export interface OperationResult {
  status: VoiceOutcome | 'confirm';
  /** The step's own title, as its executor reported it ('' when none). */
  title: string;
  /** What the receipts proved: null when the step sent nothing to prove or did not finish. */
  proof: null | 'applied' | 'unchanged' | 'failed';
  error?: string;
  ackIds: string[];
}

export async function runOperation(deps: OperationDeps, operationId: string, run: () => void, opts: { allowAsk?: boolean } = {}): Promise<OperationResult> {
  const endAcks = deps.beginActionAcks(operationId);
  let title = '';
  const outcome = new Promise<VoiceOutcome>((resolve) =>
    deps.outcomeWaiters.set(operationId, (st, t) => {
      title = t || '';
      resolve(st);
    })
  );
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<VoiceOutcome>((resolve) => {
    timer = setTimeout(() => resolve('pending'), deps.limitMs);
  });
  const races: Array<Promise<VoiceOutcome | 'confirm'>> = [outcome, limit];
  if (opts.allowAsk && deps.askWaiters) {
    races.push(
      new Promise<'confirm'>((resolve) =>
        deps.askWaiters!.set(operationId, (q) => {
          title = q;
          resolve('confirm');
        })
      )
    );
  }
  try {
    deps.runInOperation(operationId, run);
  } catch (err) {
    deps.outcomeWaiters.get(operationId)?.('error', err instanceof Error ? err.message : 'error');
  }
  const status = await Promise.race(races);
  if (timer) clearTimeout(timer);
  deps.outcomeWaiters.delete(operationId);
  deps.askWaiters?.delete(operationId);
  const ackIds = endAcks();
  if (status !== 'done' || !ackIds.length) return { status, title, proof: null, ackIds };
  const proof = summarizeAcks(await deps.waitForActionAcks(ackIds));
  return { status, title, proof: proof?.status ?? null, error: proof?.error, ackIds };
}

/** How a multi-step plan ended, from its steps' outcomes. */
export function planVerdict(outcomes: Array<{ status: VoiceOutcome }>, total: number, stopped: boolean): {
  status: 'done' | 'partial' | 'cancelled' | 'error';
  done: number;
  pending: number;
  stoppedByTeacher: boolean;
} {
  const count = (s: VoiceOutcome) => outcomes.filter((o) => o.status === s).length;
  const done = count('done');
  const settled = done + count('info');
  if (done === total || (settled === total && done > 0)) return { status: 'done', done, pending: 0, stoppedByTeacher: false };
  if (done > 0) return { status: 'partial', done, pending: count('pending'), stoppedByTeacher: stopped && count('cancelled') > 0 };
  // "Stopped" only when the teacher (or a "no") stopped it; a failed step is an error.
  const stoppedOnly = count('cancelled') > 0 && count('error') === 0;
  return { status: stoppedOnly ? 'cancelled' : 'error', done: 0, pending: count('pending'), stoppedByTeacher: stoppedOnly };
}
