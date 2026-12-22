/**
 * A real Postgres and real server processes: a server is replaced while a class draws, and one
 * starts while the database is away. Needs a Postgres of its own to stop and start, so it runs on
 * a machine that has one installed.
 */
const { WebSocket, check, run, sleep, startServer, postgres } = require('./lib.cjs');
const api = async (port, url, opts) => { const r = await fetch(`http://127.0.0.1:${port}${url}`, opts); return { status: r.status, body: await r.json().catch(() => null) }; };
function join(port, room, token) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  ws.msgs = [];
  ws.closed = new Promise((r) => ws.on('close', (code) => r(code)));
  ws.on('message', (d) => ws.msgs.push(JSON.parse(d)));
  return new Promise((resolve, reject) => {
    ws.on('error', reject);
    ws.on('open', () => ws.send(JSON.stringify({ type: 'room:join', roomCode: room, role: 'teacher', clientId: 't1', name: 'T', teacherToken: token })));
    const t = setInterval(() => { const s = ws.msgs.find((m) => m.type === 'room:state' || m.type === 'room:error'); if (s) { clearInterval(t); ws.state = s; resolve(ws); } }, 20);
  });
}
const stroke = (page, id) => JSON.stringify({ type: 'board:element_add', pageId: page, element: { id, kind: 'text', x: 1, y: 1, text: id, color: '#000', fontSize: 16, createdAt: 1 } });

run(async () => {
  const pg = await postgres(5544);
  if (!pg || !pg.stop) return console.log('SKIPPED: no Postgres installed here');
  const env = { DATABASE_URL: pg.url };
  const a = await startServer(4101, env);
  const made = (await api(4101, '/api/rooms', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Βολές', subject: 'Φυσική' }) })).body;
  const code = made.room.code, token = made.teacherToken, page = made.room.pages[0].id;
  const t = await join(4101, code, token);
  t.send(JSON.stringify({ type: 'ping' }));
  t.send(stroke(page, 'first'));
  await sleep(400);
  check(t.msgs.some((m) => m.type === 'pong'), 'ping is answered');

  // Deploy: B starts and restores while the class keeps drawing on A; then A is told to stop.
  const b = await startServer(4102, env);
  t.send(stroke(page, 'during-deploy'));
  await sleep(30);
  a.proc.kill('SIGTERM');
  const began = Date.now();
  t.send(stroke(page, 'after-sigterm'));
  const closeCode = await t.closed;
  check(closeCode === 1012, `the class is sent to the new server (close ${closeCode})`);
  await a.exited;
  check(Date.now() - began < 6000, `old server is gone in ${Date.now() - began} ms (was 12 s)`);
  await sleep(2500); // the client's wait after 1012
  const t2 = await join(4102, code, token);
  const ids = t2.state.room.pages[0].elements.map((e) => e.id);
  check(['first', 'during-deploy', 'after-sigterm'].every((x) => ids.includes(x)), `nothing drawn is lost: ${ids.join(', ')}`);
  t2.close();
  await b.stop();

  // The database is down when a fresh server starts.
  pg.stop();
  const c = await startServer(4103, env);
  const h = c.health;
  check(h.cloudStorage.restorePending === true, 'health says the data is still on its way');
  const missing = await api(4103, `/api/rooms/${code}`, { headers: { 'Accept-Language': 'el' } });
  check(missing.status === 503, `a saved classroom answers "still loading", not "not found" (${missing.status}: ${missing.body?.error})`);
  const w = await join(4103, code, token);
  check(w.state.type === 'room:error' && /still loading|φορτώνει/.test(w.state.message), `joining says the same (${w.state.message})`);
  w.close();
  pg.start();
  let back = false;
  for (let i = 0; i < 80 && !back; i++) { await sleep(250); back = (await api(4103, '/api/health')).body.cloudStorage.restorePending === false; }
  check(back, 'data restored once the database is back');
  const t3 = await join(4103, code, token);
  check(t3.state.type === 'room:state' && t3.state.room.pages[0].elements.length === 3, 'the classroom is there without a restart');
  t3.close();
  await c.stop();
});
