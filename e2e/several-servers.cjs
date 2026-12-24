/**
 * Three real servers at once on one real Postgres. Requests and connections go to any of them, as
 * the hosting sends them: a class must not notice. Then the server that has the class is stopped in
 * order, killed, and frozen for a while, and nothing that was confirmed may be lost.
 */
const { WebSocket, check, run, sleep, startServer, postgres } = require('./lib.cjs');

let servers = [], turn = 0;
/** Another server every time. */
const any = () => servers[turn++ % servers.length];
let cookie = '';
async function ask(url, { on = any(), body, method, headers = {}, raw } = {}) {
  const r = await fetch(on.url + url, {
    method: method ?? (body === undefined ? 'GET' : 'POST'),
    headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(cookie ? { cookie } : {}), ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (raw) return r;
  return { status: r.status, body: await r.json().catch(() => null) };
}
async function until(what, ok, ms = 20_000) {
  const began = Date.now();
  for (;;) {
    const v = await Promise.resolve(ok()).catch(() => null);
    if (v) return { v, took: Date.now() - began };
    if (Date.now() - began > ms) throw new Error(`not in time: ${what}`);
    await sleep(100);
  }
}
/** Who has what, from the servers themselves. */
const having = async () => Object.fromEntries(await Promise.all(servers.map(async (s) => [s.port, (await (await fetch(`${s.url}/api/health`)).json()).together])));
const ownerOf = async (code) => { const h = await having(); const at = servers.filter((s) => h[s.port].classrooms.includes(code)); return at.length === 1 ? at[0] : null; };

function connect(code, who, on = any()) {
  const ws = new WebSocket(`${on.url.replace('http', 'ws')}/ws?room=${code}`);
  ws.msgs = [];
  ws.closed = new Promise((r) => ws.on('close', (c) => r(c)));
  ws.on('message', (d) => ws.msgs.push(JSON.parse(d)));
  ws.say = (m) => ws.send(JSON.stringify(m));
  return new Promise((resolve, reject) => {
    ws.on('error', reject);
    ws.on('close', () => reject(new Error('closed')));
    ws.on('open', () => ws.say({ type: 'room:join', roomCode: code, name: who.clientId, ...who }));
    const t = setInterval(() => {
      const s = ws.msgs.find((m) => m.type === 'room:state' || m.type === 'room:error');
      if (!s) return;
      clearInterval(t);
      ws.room = s.room;
      if (s.type === 'room:error') reject(new Error(s.message));
      else resolve(ws);
    }, 10);
  });
}
/** As the page does: tries until a server lets it in. */
const again = async (code, who) => (await until('back in the class', () => connect(code, who), 25_000));
let seq = 0;
/** A drawing that the teacher's device keeps until the server says that it is stored. */
async function draw(ws, page, id) {
  const n = ++seq;
  ws.say({ type: 'board:element_add', pageId: page, element: { id, kind: 'text', x: 1, y: 1, text: id, color: '#000', fontSize: 16, createdAt: Date.now() }, journal: { id: 'j-severalservers1', seq: n } });
  await until(`${id} stored`, () => ws.msgs.some((m) => m.type === 'op:saved' && m.upTo >= n), 8000);
}
const drawn = (ws) => ws.room.pages[0].elements.map((e) => e.id);

run(async () => {
  const pg = await postgres(5547);
  if (!pg) throw new Error('This check needs Postgres (or E2E_DATABASE_URL).');
  const env = { DATABASE_URL: pg.url, SEVERAL_SERVERS: '1', SESSION_SECRET: 'the-same-for-all-of-them-0123456789' };
  servers = await Promise.all([4140, 4141, 4142].map((p) => startServer(p, { ...env, SERVER_ADDRESS: `127.0.0.1:${p}` })));
  await until('all joined', async () => Object.values(await having()).every((t) => t.ready));

  // An account made at one server is known at the others at once.
  const reg = await ask('/api/auth/register', { raw: true, body: { name: 'Δοκιμή', email: 'several@example.com', password: 'Rehearsal-2026!' } });
  cookie = (reg.headers.get('set-cookie') || '').split(';')[0];
  const me = await Promise.all(servers.map((on) => ask('/api/auth/me', { on })));
  check(reg.ok && me.every((m) => m.body?.user?.email === 'several@example.com'), 'a teacher who registered at one server is signed in at all of them');

  // Twelve classes, opened wherever the request landed.
  const rooms = [];
  for (let i = 0; i < 12; i++) rooms.push((await ask('/api/rooms', { body: { title: `Τμήμα ${i}` } })).body);
  const found = await Promise.all(rooms.flatMap((r) => servers.map((on) => ask(`/api/rooms/${r.room.code}`, { on }))));
  check(found.every((f) => f.status === 200), `each class is found at every server (${found.filter((f) => f.status === 200).length} of 36)`);
  const h = await having();
  const spread = servers.map((s) => rooms.filter((r) => h[s.port].classrooms.includes(r.room.code)).length);
  check(spread.reduce((a, b) => a + b) === 12 && spread.filter(Boolean).length >= 2, `each class has exactly one server, and they are spread: ${spread.join(' + ')}`);
  check(Object.values(h).filter((t) => t.home).length === 1, 'one server has all that is not in a class');

  // Teacher and students of one class arrive at different servers.
  const { room, teacherToken } = rooms[0], code = room.code, page = room.pages[0].id;
  const teacher = { role: 'teacher', clientId: 't1', teacherToken };
  let t = await connect(code, teacher, servers[0]);
  const students = await Promise.all(servers.map((on, i) => connect(code, { role: 'student', clientId: `s${i}`, clientKey: `key-of-student-${i}` }, on)));
  await draw(t, page, 'first');
  const saw = await until('all see it', () => students.every((s) => s.msgs.some((m) => JSON.stringify(m).includes('"first"'))), 3000).catch(() => null);
  check(saw, 'what the teacher draws reaches the students of all servers');
  check(t.msgs.some((m) => m.type === 'presence:update' && m.students.filter((s) => s.online).length === 3), 'and the class counts all three');

  // A paper for the class: made, written, handed in and marked at different servers.
  const T = { 'x-teacher-token': teacherToken };
  const made = await ask(`/api/rooms/${code}/exams`, { headers: T, body: { subject: 'C-2358', seed: 11, scope: 'Γ', title: 'Φυσική' } });
  const base = `/api/exams/${made.body.paper.id}`, share = `?s=${made.body.paper.shareToken}`;
  const mine = (await ask(`${base}/start${share}`, { body: { name: 'Μαρία' } })).body;
  const handed = await ask(`${base}/mine/${mine.sheetId}${share}`, { headers: { 'x-sheet-key': mine.sheetKey }, body: { answers: {}, handIn: true } });
  const marking = await Promise.all(servers.map((on) => ask(`${base}/marking`, { on, headers: T })));
  check(handed.status === 200 && marking.every((m) => m.status === 200 && JSON.stringify(m.body).includes('Μαρία')), 'a paper handed in at one server is there to be marked at all of them');

  // Nobody outside can claim to be one of the servers.
  const owner = await ownerOf(code);
  await Promise.all(servers.map((on) => ask(`/internal/give-back/${encodeURIComponent(`room:${code}`)}`, { on, body: {}, headers: { 'x-lumina-hop': `MS4yLjMuNA.${Date.now()}.bm90LXNpZ25lZA` } })));
  check((await ownerOf(code))?.port === owner.port && t.readyState === 1, 'a forged request between servers changes nothing');

  /* The server that has the class is replaced in order. */
  const goneBy = Promise.all([t.closed, ...students.map((s) => s.closed)]);
  servers = servers.filter((s) => s !== owner);
  owner.proc.kill('SIGTERM');
  const closeCodes = new Set(await goneBy);
  let back = await again(code, teacher);
  t = back.v;
  check(closeCodes.size === 1 && closeCodes.has(1012) && drawn(t).includes('first'), `replaced in order: the class is back at another server after ${back.took} ms, with its board`);
  await owner.exited;
  servers.push(await startServer(4143, { ...env, SERVER_ADDRESS: '127.0.0.1:4143' }));
  await until('the new one joined', async () => Object.values(await having()).every((x) => x.ready));
  check((await ask(`/api/rooms/${code}`, { on: servers[2] })).status === 200, 'a server that starts later finds the class');

  /* It is killed: no goodbye. */
  await draw(t, page, 'before-kill');
  const second = await ownerOf(code);
  servers = servers.filter((s) => s !== second);
  second.proc.kill('SIGKILL');
  await t.closed;
  back = await again(code, teacher);
  t = back.v;
  check(['first', 'before-kill'].every((x) => drawn(t).includes(x)) && back.took < 15_000, `killed: the class is back after ${back.took} ms with everything that was confirmed`);

  /* It is frozen, another takes over, and it wakes up believing that the class is still its own. */
  servers.push(await startServer(4144, { ...env, SERVER_ADDRESS: '127.0.0.1:4144' }));
  await until('the new one joined', async () => Object.values(await having()).every((x) => x.ready));
  const frozen = await ownerOf(code), stale = t;
  frozen.proc.kill('SIGSTOP');
  servers = servers.filter((s) => s !== frozen);
  // Said to the frozen one: it reads this when it wakes.
  stale.say({ type: 'board:element_add', pageId: page, element: { id: 'too-late', kind: 'text', x: 1, y: 1, text: 'x', color: '#000', fontSize: 16, createdAt: 1 }, journal: { id: 'j-frozenserver01', seq: 1 } });
  back = await again(code, teacher);
  t = back.v;
  check(back.took < 20_000, `frozen: another server has the class after ${back.took} ms`);
  await draw(t, page, 'after-takeover');
  frozen.proc.kill('SIGCONT');
  await stale.closed;
  await sleep(1500);
  await draw(t, page, 'last');
  check(!stale.msgs.some((m) => m.type === 'op:saved' && m.journalId === 'j-frozenserver01'), 'the frozen one told nobody that a late change was saved');
  servers.push(frozen);
  const seen = [];
  for (const on of servers) { const x = await connect(code, { ...teacher, clientId: 't2' }, on); seen.push(drawn(x).join()); x.close(); }
  check(seen.every((x) => x === 'first,before-kill,after-takeover,last'), `and its old copy did not overwrite the class: ${seen[0]}`);

  /* The account is deleted at whichever server, while its classes are at all of them. */
  const del = await ask('/api/privacy/account', { method: 'DELETE', body: { confirmEmail: 'several@example.com' } });
  await sleep(1500);
  const left = await Promise.all(rooms.flatMap((r) => servers.map((on) => ask(`/api/rooms/${r.room.code}`, { on }))));
  check(del.body?.classrooms === 12 && left.every((x) => x.status === 404), `a deleted account's classes are gone everywhere (${del.status}, ${left.filter((x) => x.status !== 404).length} left)`);
  const logs = servers.map((s) => s.log).join('\n');
  check(!/Unhandled|Uncaught|TypeError/.test(logs), `no server stumbled${/Unhandled|Uncaught|TypeError/.test(logs) ? `: ${/.*(Unhandled|Uncaught|TypeError)[\s\S]{0,400}/.exec(logs)[0]}` : ''}`);
});
