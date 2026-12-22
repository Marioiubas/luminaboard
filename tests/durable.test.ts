import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { WebSocket } from 'ws';
import { luminaDb } from '../server/db';
import { roomManager } from '../server/roomManager';
import { attachWebSocketServer } from '../server/wsHandler';
import { JournalLink } from '../shared/journalLink';
import type { JournalStorage } from '../shared/opJournal';
import type { ClientWSMessage, ServerWSMessage } from '../shared/types';

/** Second review: nothing is confirmed before it is stored, and nothing unconfirmed is forgotten. */
class MemoryStorage implements JournalStorage {
  map = new Map<string, string>();
  getItem = (k: string) => this.map.get(k) ?? null;
  setItem = (k: string, v: string) => void this.map.set(k, v);
  removeItem = (k: string) => void this.map.delete(k);
  keys = () => [...this.map.keys()];
}

let server: http.Server;
let url = '';
const open: WebSocket[] = [];
before(async () => {
  server = http.createServer();
  attachWebSocketServer(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  url = `ws://127.0.0.1:${(server.address() as AddressInfo).port}/ws`;
});
after(() => {
  for (const ws of open) ws.terminate();
  roomManager.flushAllSaves();
  server.close();
  server.closeAllConnections();
});

const until = async (what: string, ok: () => boolean, ms = 4000) => {
  const end = Date.now() + ms;
  while (!ok()) {
    if (Date.now() > end) throw new Error(`timed out: ${what}`);
    await new Promise((r) => setTimeout(r, 5));
  }
};

/** A person's screen: the same link the browser uses, on a real socket. */
class Screen {
  ws!: WebSocket;
  got: ServerWSMessage[] = [];
  missing: ClientWSMessage[] = [];
  refused: string[] = [];
  /** The connection dies after this many replayed messages. */
  cutAfter = Infinity;
  link: JournalLink<ClientWSMessage>;
  constructor(private code: string, storage: JournalStorage, private as: { token?: string; id?: string } = {}) {
    this.link = new JournalLink<ClientWSMessage>(storage, `t:${code}:${as.id ?? 'teacher'}`);
  }
  async connect() {
    const ws = (this.ws = new WebSocket(url));
    open.push(ws);
    let inClass = false;
    ws.on('message', (raw) => {
      const m = JSON.parse(raw.toString()) as ServerWSMessage;
      this.got.push(m);
      if (m.type === 'room:state' && !inClass) {
        inClass = true;
        let n = 0;
        this.missing = this.link.joined((x) => (n++ < this.cutAfter ? ws.send(JSON.stringify(x)) : undefined), m.opMarks);
        if (this.cutAfter !== Infinity) this.drop(false);
      }
      if (m.type === 'op:saved') {
        this.link.saved(m.journalId, m.upTo);
        for (const r of m.refused ?? []) this.refused.push(r.error);
      }
    });
    await new Promise((r) => ws.once('open', r));
    ws.send(JSON.stringify({ type: 'room:join', roomCode: this.code, role: this.as.token ? 'teacher' : 'student', clientId: this.as.id ?? 'c-teacher', clientKey: `key-${this.as.id}-0123456789abcdef`, name: this.as.id ?? 'T', teacherToken: this.as.token, journals: this.link.ids() }));
    await until('joined', () => inClass);
  }
  drop(hard = true) {
    this.link.lost();
    if (hard) this.ws.terminate();
    else this.ws.close();
  }
}

const stroke = (pageId: string, id: string) => ({ type: 'board:element_add', pageId, element: { id, kind: 'text', x: 1, y: 1, text: id, color: '#000', fontSize: 16 } }) as unknown as ClientWSMessage;
const stored = (code: string) => luminaDb.loadAllRooms().find((r) => r.code === code)!;
const ids = (code: string) => stored(code).state.pages[0].elements.map((e) => e.id);

test('a second drop in the middle of a replay loses nothing and repeats nothing', async () => {
  const { room, teacherToken } = roomManager.createRoom({ title: 'Drop' });
  const page = room.pages[0].id;
  const storage = new MemoryStorage();
  const s = new Screen(room.code, storage, { token: teacherToken });
  for (let i = 0; i < 6; i++) s.link.push(stroke(page, `e${i}`));
  s.link.push({ type: 'board:page_add', title: 'New', background: 'grid' } as unknown as ClientWSMessage);
  assert.equal(s.link.waiting(), 7);

  s.cutAfter = 3; // the network dies again while they are being sent
  await s.connect();
  assert.ok(s.link.waiting() >= 4, 'what was not confirmed is still kept');
  await until('first part taken in', () => roomManager.getRoom(room.code)!.pages[0].elements.length === 3);

  s.cutAfter = Infinity;
  await s.connect();
  await until('confirmed', () => s.link.waiting() === 0);
  assert.deepEqual(ids(room.code), ['e0', 'e1', 'e2', 'e3', 'e4', 'e5']);
  assert.equal(stored(room.code).state.pages.length, 2, 'the slide is added once');
  assert.equal(storage.map.size, 0);

  // The confirmation itself is lost: everything goes again, nothing is made twice.
  s.link.push({ type: 'board:page_add', title: 'Again', background: 'grid' } as unknown as ClientWSMessage);
  await until('added', () => roomManager.getRoom(room.code)!.pages.length === 3);
  s.drop();
  if (s.link.waiting()) {
    await s.connect();
    await until('confirmed again', () => s.link.waiting() === 0);
  }
  assert.equal(stored(room.code).state.pages.length, 3);
  s.drop();
});

test('a closed tab\'s changes are taken over, also when that tab turns out to be alive', async () => {
  const { room, teacherToken } = roomManager.createRoom({ title: 'Tabs' });
  const page = room.pages[0].id;
  const storage = new MemoryStorage();
  const a = new Screen(room.code, storage, { token: teacherToken });
  a.link.push(stroke(page, 'a1'));
  a.link.push({ type: 'board:page_add', title: 'A', background: 'grid' } as unknown as ClientWSMessage);
  const b = new Screen(room.code, storage, { token: teacherToken });
  assert.equal(b.link.waiting(), 2);
  await Promise.all([a.connect(), b.connect()]);
  await until('both confirmed', () => a.link.waiting() + b.link.waiting() === 0);
  assert.deepEqual(ids(room.code), ['a1']);
  assert.equal(stored(room.code).state.pages.length, 2);
  assert.equal(storage.map.size, 0);
  a.drop();
  b.drop();
});

test('no confirmation while the database refuses to write; it comes when it works again', async () => {
  const { room, teacherToken } = roomManager.createRoom({ title: 'Disk' });
  const page = room.pages[0].id;
  const s = new Screen(room.code, new MemoryStorage(), { token: teacherToken });
  await s.connect();
  const real = luminaDb.saveRoom.bind(luminaDb);
  const log = console.error;
  console.error = () => undefined;
  let tries = 0;
  luminaDb.saveRoom = () => {
    tries++;
    throw new Error('disk full');
  };
  try {
    s.link.push(stroke(page, 'kept'));
    // Lumina's receipt: the class saw it, but it is not stored, so it must not count as done.
    s.ws.send(JSON.stringify({ ...stroke(page, 'lumina'), ackId: 'ack-1' }));
    await until('receipt', () => s.got.some((m) => m.type === 'action:ack'));
    const ack = s.got.find((m) => m.type === 'action:ack') as Extract<ServerWSMessage, { type: 'action:ack' }>;
    assert.deepEqual([ack.ok, ack.applied, ack.error], [false, true, 'not_saved']);
    assert.ok(tries >= 1);
    assert.equal(s.got.some((m) => m.type === 'op:saved'), false);
  } finally {
    luminaDb.saveRoom = real;
    console.error = log;
  }
  await until('confirmed after the retry', () => s.got.some((m) => m.type === 'op:saved'));
  assert.deepEqual(ids(room.code).sort(), ['kept', 'lumina']);
  s.ws.send(JSON.stringify({ ...stroke(page, 'after'), ackId: 'ack-2' }));
  await until('receipt', () => s.got.some((m) => m.type === 'action:ack' && m.ackId === 'ack-2'));
  assert.ok(ids(room.code).includes('after'), 'stored before the receipt says so');
  s.drop();
});

test('steady drawing is written at least every second or so', async () => {
  const { room } = roomManager.createRoom({ title: 'Steady' });
  const page = room.pages[0].id;
  const timer = setInterval(() => roomManager.addElement(room.code, page, { id: `s${Date.now()}`, kind: 'text' } as never), 50);
  try {
    await until('written while still drawing', () => ids(room.code).length > 0, 2500);
  } finally {
    clearInterval(timer);
  }
});

test('changes that cannot be made any more are reported, not dropped in silence', async () => {
  const { room, teacherToken } = roomManager.createRoom({ title: 'Refused' });
  const page = room.pages[0].id;
  const pupil = new Screen(room.code, new MemoryStorage(), { id: 'c-pupil' });
  pupil.link.push(stroke(page, 'not-allowed'));
  await pupil.connect();
  await until('answered', () => pupil.refused.length > 0);
  assert.deepEqual(pupil.refused, ['not_allowed']);
  assert.equal(pupil.link.waiting(), 0);

  const t = new Screen(room.code, new MemoryStorage(), { token: teacherToken });
  t.link.push(stroke('gone', 'x'));
  await t.connect();
  await until('answered', () => t.refused.length > 0);
  assert.deepEqual(t.refused, ['page_gone']);
  assert.deepEqual(ids(room.code), []);
  t.drop();
  pupil.drop();
});

test('with a server from before the update everything is sent once, as it used to be', () => {
  const link = new JournalLink<ClientWSMessage>(new MemoryStorage(), 'old');
  link.push(stroke('p', 'a'));
  const sent: ClientWSMessage[] = [];
  link.joined((m) => void sent.push(m), undefined);
  link.push(stroke('p', 'b'));
  assert.deepEqual(sent.map((m) => 'journal' in m), [false, false]);
  assert.equal(link.waiting(), 0);
});

test('a message too big for the server is given up, the rest is kept', () => {
  const link = new JournalLink<ClientWSMessage>(new MemoryStorage(), 'big');
  link.push(stroke('p', 'a'));
  link.push(stroke('p', 'x'.repeat(5000)));
  link.push(stroke('p', 'b'));
  assert.equal(link.tooBig(), true);
  const sent: ClientWSMessage[] = [];
  link.joined((m) => void sent.push(m), {});
  assert.deepEqual(sent.map((m) => (m as unknown as { element: { id: string } }).element.id), ['a', 'b']);
});
