/** Practice papers: the paper somebody took is the one that is marked, also after the questions change. */
import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import express from 'express';
import type { ExamPaperView, ExamResult } from '../shared/exam/types';
import { ClassExams } from '../server/exam/classStore';
import { local } from './examBackends';
import { makePaper } from '../server/exam/paper';
import { examRoutes } from '../server/exam/routes';
import { openPaper, sealPaper } from '../server/exam/sealed';

const app = express();
app.use(express.json({ limit: '1mb' }));
examRoutes(app, { store: new ClassExams(local), isRoomTeacher: () => false, sameSecret: () => false, shareTokenFrom: () => undefined, studentIdFor: () => undefined, seen: () => {}, gate: { given: async () => null, approved: async () => { throw new Error('not here'); } }, aiLimit: (_q, _s, next) => next() });
const mark = async (base: string, body: unknown, what = 'mark') => { const r = await fetch(`${base}/api/exam/${what}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, body: (await r.json()) as ExamResult }; };

test('a sealed paper opens only here and only whole', () => {
  const p = makePaper('C-2355', 5, 'Β')!;
  const s = sealPaper(p);
  assert.deepEqual(openPaper(s), JSON.parse(JSON.stringify(p)));
  assert.notEqual(sealPaper(p), s);
  // Nothing of the answers can be read in it.
  assert.doesNotMatch(Buffer.from(s, 'base64url').toString('latin1'), /keys|answer|lim|frac/);
  const mid = s.length >> 1;
  for (const bad of [undefined, null, 5, {}, '', 'abc', s.slice(0, -4), s.slice(0, mid) + (s[mid] === 'A' ? 'B' : 'A') + s.slice(mid + 1), 'A'.repeat(700_000)]) assert.equal(openPaper(bad), null);
});

test('a paper started before the questions changed is marked with its own answers', async (t) => {
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const view = (await (await fetch(`${base}/api/exam/paper?subject=C-2355&seed=5&scope=${encodeURIComponent('Β')}`)).json()) as ExamPaperView;
  assert.ok(view.sealed && !('keys' in view));
  const now = { subject: 'C-2355', seed: 5, scope: 'Β', rev: view.rev, answers: {} };
  assert.equal((await mark(base, now)).status, 200);
  // As if another version of the app had made it: other questions, another number, a section that is gone.
  const old = makePaper('C-2355', 6, 'Β')!;
  const item = old.view.questions[0].items.find((i) => i.kind === 'number')!;
  const key = old.keys[item.id].key;
  const theirs = { ...now, rev: old.view.rev, answers: { [item.id]: key.k === 'number' ? String(key.v) : '' } };
  assert.equal((await mark(base, theirs)).status, 409);
  // Remarks on an essay say the same, not that there is no such paper.
  assert.equal((await mark(base, theirs, 'remarks')).status, 409);
  assert.equal((await mark(base, { ...theirs, subject: 'x' }, 'remarks')).status, 404);
  for (const scope of ['Β', '2433/9.9']) {
    const r = await mark(base, { ...theirs, scope, sealed: sealPaper(old) });
    assert.equal(r.status, 200);
    assert.equal(r.body.marks.find((m) => m.id === item.id)!.state, 'right');
  }
  // A sealed paper for another rev is not that paper.
  assert.equal((await mark(base, { ...theirs, rev: 'x', sealed: sealPaper(old) })).status, 409);
  assert.equal((await mark(base, { ...theirs, scope: '2433/9.9' })).status, 404);
});

test('a formula that was only tried at values says so', async () => {
  const { markPaper } = await import('../server/exam/paper');
  const seen = new Set<string>();
  for (let n = 1; n < 60 && seen.size < 1; n++) for (const part of ['Β', 'Γ', 'Δ']) {
    const p = makePaper('C-2355', n, part)!;
    for (const i of p.view.questions.flatMap((q) => q.items)) {
      const k = p.keys[i.id].key;
      if (k.k !== 'formula') continue;
      const plain = markPaper(p, { [i.id]: k.src }).marks.find((m) => m.id === i.id)!;
      assert.equal(plain.state, 'right', k.src);
      const twisted = markPaper(p, { [i.id]: `(${k.src})*(ημ(x)^2+συν(x)^2)` }).marks.find((m) => m.id === i.id)!;
      if (twisted.note === 'sampled') { assert.equal(twisted.state, 'right'); seen.add(k.src); }
    }
  }
  assert.ok(seen.size);
});
