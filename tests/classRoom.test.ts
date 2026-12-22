/** What the class rehearsal found: slide updates that resend everything, and classmates' data on students' screens. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyPagesLite, markKnown, toPagesLite } from '../shared/pageSync';
import { roomForStudents, studentSafeMessage } from '../server/studentView';
import type { BoardElement, BoardPage, RoomState } from '../shared/types';

const text = (id: string): BoardElement => ({ id, kind: 'text', x: 0, y: 0, text: id, color: '#000', fontSize: 20, createdAt: 1 });
const image = (id: string): BoardElement => ({ id, kind: 'image', x: 0, y: 0, width: 10, height: 10, dataUrl: 'x'.repeat(100_000), createdAt: 1 }) as BoardElement;
const page = (id: string, ...elements: BoardElement[]): BoardPage => ({ id, title: id, background: 'white', elements, createdAt: 1 });
const copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

test('a slide change sends what is new, and the screen ends up with the same slides', () => {
  const known = new WeakSet<object>();
  const server = [page('a', image('i1'), text('t1')), page('b', image('i2'))];
  let screen = copy(server);
  markKnown(known, server);
  const update = (changed: string) => {
    const msg = copy(toPagesLite(server, changed, changed, known));
    markKnown(known, server);
    screen = applyPagesLite(screen, msg)!;
    assert.deepEqual(screen, copy(server));
    return JSON.stringify(msg).length;
  };
  assert.ok(update('b') < 400, 'turning a slide');
  server[0].elements.pop();
  assert.ok(update('a') < 400, 'undo');
  server[0].title = 'Νέος τίτλος';
  update('a');
  server.push(page('c', image('i3')));
  assert.ok(update('c') > 100_000, 'a new slide is sent whole');
  server[1] = page('b', text('t2')); // replaced behind the screen's back (live notes)
  update('c');
  server.splice(0, 1);
  update('c');
});

test('a screen that misses something asks for everything instead of losing it', () => {
  const known = new WeakSet<object>();
  const server = [page('a', image('i1')), page('b')];
  markKnown(known, server);
  assert.equal(applyPagesLite([page('b')], copy(toPagesLite(server, 'b', 'b', known))), null);
  assert.equal(applyPagesLite([page('a'), page('b')], copy(toPagesLite(server, 'a', 'a', known))), null);
});

test("students get nothing classmates handed in, signalled or asked anonymously", () => {
  const board = (clientId: string) => ({ clientId, studentName: clientId, thumbnailDataUrl: '', strokes: [], noteText: `work of ${clientId}`, submitted: true, updatedAt: 1 });
  const room = {
    code: 'R', artifacts: [], pages: [],
    miniBoards: { me: board('me'), other: board('other') },
    questions: [{ id: 'q', authorName: 'Anonymous', clientId: 'other', anonymous: true, text: '?', upvotes: 2, upvotedBy: ['other', 'me'], answered: false, pinned: false, createdAt: 1 }],
    activePoll: { id: 'p', question: '?', options: [], closed: false, createdAt: 1, votedClientIds: ['other'] },
    confusionPins: [{ id: 'c', pageId: 'a', x: 0, y: 0, clientId: 'other', createdAt: 1, resolved: false }],
    students: [{ clientId: 'other', name: 'Άννα', pulse: 'lost', online: true, joinedAt: 1, lastActiveAt: 1 }],
    waitingStudents: [{ clientId: 'w', name: 'Νίκος', requestedAt: 1 }],
  } as unknown as RoomState;
  const mine = roomForStudents(room, 'me');
  assert.deepEqual(Object.keys(mine.miniBoards), ['me']);
  assert.equal(mine.questions[0].clientId, '');
  assert.deepEqual(mine.questions[0].upvotedBy, ['me']);
  assert.equal(mine.questions[0].upvotes, 2);
  assert.deepEqual(mine.activePoll?.votedClientIds, []);
  assert.deepEqual(mine.confusionPins, []);
  assert.equal(mine.students[0].pulse, 'following');
  assert.deepEqual(mine.waitingStudents, []);
  assert.equal(studentSafeMessage({ type: 'miniboard:student_updated', miniBoard: board('other') }, room, 'me'), null);
  assert.ok(studentSafeMessage({ type: 'miniboard:student_updated', miniBoard: board('me') }, room, 'me'));
  assert.equal(studentSafeMessage({ type: 'room:waiting_updated', waitingStudents: room.waitingStudents }, room, 'me'), null);
});
