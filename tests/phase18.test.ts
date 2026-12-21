import test from 'node:test';
import assert from 'node:assert/strict';
import { handwritingFor, readHandwriting, setHandwritingForTests } from '../server/ai/handwritingReader';
import { setJsonAIForTests } from '../server/ai/providerRunner';
import { isTrackedAction, summarizeAcks, type ActionAckResult } from '../shared/actionAck';
import { noteAckEffect, runWithAck } from '../server/actionAck';

test('an older picture read late never overwrites a newer reading', async () => {
  // The first picture is slow to read, the second (newer ink) is fast.
  setJsonAIForTests(async (p) => {
    const old = p.imageBase64 === 'data:image/png;base64,OLD';
    await new Promise((r) => setTimeout(r, old ? 150 : 20));
    return { raw: { items: [{ where: 'center', text: old ? 'x + 3 = 5' : 'x = 2' }] }, providerUsed: 'test' };
  });
  try {
    const older = readHandwriting('R18', 'p1', 'k-old', 'data:image/png;base64,OLD');
    const newer = readHandwriting('R18', 'p1', 'k-new', 'data:image/png;base64,NEW');
    await newer;
    await older; // finishes last
    const seen = await handwritingFor('R18', 'p1', 'k-new', 0);
    assert.deepEqual(seen, { items: [{ where: 'center', text: 'x = 2' }], stale: false });
  } finally {
    setJsonAIForTests(null);
    setHandwritingForTests('R18', 'p1', null);
  }
});

test('which messages carry an ack', () => {
  for (const t of ['board:element_add', 'board:background', 'poll:create', 'board:page_add', 'class:announce', 'board:stroke_end'])
    assert.equal(isTrackedAction(t), true, t);
  for (const t of ['board:cursor', 'board:stroke_point', 'listener:transcript_add', 'live:command', 'live:quick_test', 'rtc:signal'])
    assert.equal(isTrackedAction(t), false, t);
});

test('a step is proven by its acks, not by the screen', () => {
  const ok: ActionAckResult = { ok: true, applied: true };
  const same: ActionAckResult = { ok: true, applied: false };
  assert.equal(summarizeAcks([]), null);
  assert.deepEqual(summarizeAcks([ok, same]), { status: 'applied' });
  assert.deepEqual(summarizeAcks([same]), { status: 'unchanged' });
  assert.deepEqual(summarizeAcks([ok, undefined]), { status: 'failed', error: 'no confirmation' });
  assert.deepEqual(summarizeAcks([ok, { ok: false, applied: false, error: 'Only the teacher can do that.' }]), {
    status: 'failed',
    error: 'Only the teacher can do that.',
  });
});

test('the server answers each tagged change with what it did', async () => {
  const answers: Record<string, ActionAckResult> = {};
  const answer = (k: string) => (r: ActionAckResult) => {
    assert.equal(answers[k], undefined, `${k} answered once`);
    answers[k] = r;
  };
  runWithAck(answer('sync'), () => {
    noteAckEffect();
    noteAckEffect();
  });
  runWithAck(answer('refused'), () => noteAckEffect('Only the teacher can do that.'), 30);
  runWithAck(answer('nothing'), () => undefined, 30);
  runWithAck(answer('late'), () => {
    setTimeout(() => noteAckEffect(), 10);
  }, 200);
  assert.throws(() => runWithAck(answer('threw'), () => { throw new Error('boom'); }));
  noteAckEffect(); // outside any tagged message: no effect on the answers
  await new Promise((r) => setTimeout(r, 80));
  assert.deepEqual(answers.sync, { ok: true, applied: true });
  assert.deepEqual(answers.refused, { ok: false, applied: false, error: 'Only the teacher can do that.' });
  assert.deepEqual(answers.nothing, { ok: true, applied: false });
  assert.deepEqual(answers.late, { ok: true, applied: true });
  assert.deepEqual(answers.threw, { ok: false, applied: false, error: 'boom' });
});
