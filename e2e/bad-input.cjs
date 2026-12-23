// Wrong-shaped data at every address and in every live message, on a server of its own without a real AI:
// no request may end in a server error or without an answer, and the class must work afterwards.
const fs = require('node:fs');
const path = require('node:path');
const WebSocket = require('ws');
const { startServer, check, run, onExit } = require('./lib.cjs');

const SERVER = path.join(__dirname, '..', 'server');
const files = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(d, e.name)) : e.name.endsWith('.ts') ? [path.join(d, e.name)] : []));
const BAD = [null, 7, true, '', 'x', [], {}, [null], [7], { a: 1 }, [{}], 'α'.repeat(5000)];
const short = (v) => String(JSON.stringify(v)).slice(0, 24);

/** Each address with the fields its code reads, found in the code itself so that a new one is not forgotten. */
function addresses() {
  const out = [];
  for (const f of files(SERVER)) {
    const src = fs.readFileSync(f, 'utf8');
    const at = [...src.matchAll(/app\.(get|post|put|patch|delete)\('(\/api[^']+)'/g)];
    at.forEach((m, n) => {
      const body = src.slice(m.index, at[n + 1]?.index ?? m.index + 6000);
      const fields = new Set([...body.matchAll(/(?:req\.body|\bb|body)\??\.(\w+)/g)].map((x) => x[1]));
      const query = new Set([...body.matchAll(/req\.query\.(\w+)/g)].map((x) => x[1]));
      out.push({ method: m[1].toUpperCase(), path: m[2], fields: [...fields], query: [...query] });
    });
  }
  return out;
}

run(async () => {
  const many = '1000000';
  const server = await startServer(Number(process.env.E2E_LIVE_PORT || 4600) + 350, {
    NODE_OPTIONS: `--import ${path.join(__dirname, 'fake-ai.mjs')}`, ANTHROPIC_API_KEY: 'test-key',
    API_RATE_LIMIT_PER_MIN: many, AI_RATE_LIMIT_PER_MIN: many, AI_DAILY_QUOTA_PER_IP: many, WS_MAX_PER_IP: '100',
  });
  onExit(server.stop);
  const ask = async (method, url, body, headers = {}) => {
    try {
      const r = await fetch(server.url + url, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: method === 'GET' ? undefined : body, signal: AbortSignal.timeout(15_000) });
      return { status: r.status, text: await r.text() };
    } catch (err) {
      return { status: 0, text: String(err.message) };
    }
  };
  const json = async (method, url, body, headers) => JSON.parse((await ask(method, url, JSON.stringify(body), headers)).text);
  const made = await json('POST', '/api/rooms', { title: 'Δοκιμή', subject: 'Φυσική', background: 'white', language: 'el' });
  const code = made.room.code;
  const teacher = { 'x-teacher-token': made.teacherToken };
  const space = await json('POST', '/api/study-spaces', { title: 'Χώρος', subject: 'Φυσική', studentName: 'Άννα' });
  const spaceId = space.space?.id ?? space.studySpace?.id ?? space.id;
  check(Boolean(spaceId), 'a class and a study space to try on');

  const jobs = [];
  const all = addresses();
  for (const a of all) {
    // These would end the class or the space that the rest is tried on.
    if (a.method === 'DELETE' && /^\/api\/(rooms\/:code|study-spaces\/:id|privacy\/account|memory)$/.test(a.path)) continue;
    const url = a.path.replace(':code', code).replace(/:id(?=\/|$)/, a.path.includes('study-spaces') ? spaceId : 'x').replace(/:\w+/g, 'x');
    const name = `${a.method} ${a.path}`;
    if (a.method === 'GET') {
      for (const q of ['', ...a.query.flatMap((k) => [`?${k}=`, `?${k}=x&${k}=y`, `?${k}[a]=1`, `?${k}=-1`])]) jobs.push([name, a.method, url + q, undefined, q]);
      continue;
    }
    for (const b of ['', 'null', '7', '[]', '"x"', '{', '{}']) jobs.push([name, a.method, url, b, b]);
    // Nothing may leave for Google: a key that is text would be tried there.
    const good = Object.fromEntries(a.fields.filter((k) => k !== 'geminiKey').map((k) => [k, /^(history|focusGapIds)$/.test(k) ? [] : 'text']));
    for (const v of BAD) for (const k of a.fields) if (k !== 'geminiKey' || typeof v !== 'string') jobs.push([name, a.method, url, JSON.stringify({ ...good, [k]: v }), `${k}: ${short(v)}`]);
  }
  const total = jobs.length;
  const wrong = [];
  await Promise.all(Array.from({ length: 12 }, async () => {
    while (jobs.length) {
      const [name, method, url, body, what] = jobs.pop();
      const r = await ask(method, url, body, teacher);
      // 501 to 503 say that a service isn't set up or didn't answer.
      if (r.status === 0 || r.status === 500) wrong.push(`${name} with ${what}: ${r.status || r.text}`);
    }
  }));
  check(all.length > 90 && total > 2500, `${total} wrong requests to ${all.length} addresses`);
  check(!wrong.length, `none ends in a server error or without an answer${wrong.length ? `: ${wrong.length}, ${(process.env.ALL_WRONG ? wrong : wrong.slice(0, 12)).join(' | ')}` : ''}`);

  const src = fs.readFileSync(path.join(SERVER, 'wsHandler.ts'), 'utf8');
  const types = [...new Set([...src.matchAll(/'([a-z]+:[a-z_]+)'/g)].map((m) => m[1]))];
  const keys = [...new Set([...src.matchAll(/msg\.(\w+)/g)].map((m) => m[1]))].filter((k) => k !== 'type');
  const page = made.room.pages[0].id;
  const join = (who) => new Promise((ok, no) => {
    const ws = new WebSocket(`${server.url.replace('http', 'ws')}/ws`);
    ws.got = [];
    ws.on('error', no);
    ws.on('message', (d) => { const m = JSON.parse(String(d)); ws.got.push(m); if (/^room:(state|error|waiting_status)$/.test(m.type)) ok(ws); });
    ws.on('open', () => ws.send(JSON.stringify({ type: 'room:join', roomCode: code, ...who })));
  });
  const T = { role: 'teacher', teacherToken: made.teacherToken, clientId: 'T', name: 'Καθηγήτρια' };
  const before = server.log.length;
  const silent = [];
  for (const [n, v] of [undefined, ...BAD].entries()) {
    const ws = await join(T);
    if (n === 0) ws.send(JSON.stringify({ type: 'room:codraw_toggle', enabled: true }));
    const student = await join({ role: 'student', clientId: `S${n}`, clientKey: `key-${n}`, name: 'Μαθητής' });
    // Long text in every field at once would be hundreds of megabytes: a tenth of it says the same.
    const fields = Object.fromEntries(keys.map((k) => [k, typeof v === 'string' ? v.slice(0, 500) : v]));
    for (const s of [student, ws]) for (const type of types) {
      // Locking the door is allowed with any true value; the check at the end wants to come in.
      if (type === 'room:lock' || type === 'room:codraw_toggle' || type === 'room:exam_lock') continue;
      s.send(JSON.stringify({ ...fields, type }));
      s.send(JSON.stringify({ ...fields, type, pageId: page, id: 'e1', elementId: 'e1' }));
    }
    for (const s of [student, ws]) {
      const answered = new Promise((ok) => s.on('message', (d) => String(d) === '{"type":"pong"}' && ok(true)));
      s.send('{"type":"ping"}');
      const asked = Date.now();
      s.once('close', (c, why) => { s.ended = `closed ${c} ${why}`; });
      if (!(await Promise.race([answered, new Promise((ok) => setTimeout(ok, 20_000, false))]))) silent.push(`${s === ws ? 'teacher' : 'student'} after ${short(v)}: ${s.ended || `state ${s.readyState}, last ${s.got.at(-1)?.type}, ${Date.now() - asked} ms`}`);
      s.close();
    }
  }
  check(!silent.length, `after ${types.length} kinds of live message with wrong contents, everyone is still connected${silent.length ? `, except the ${silent.join('; the ')}` : ''}`);
  const failures = [...new Set([...server.log.slice(before).matchAll(/failed: (\w*Error: [^\n]+)\n\s+at [^\n]+\n?(?:\s+at [^\n]+)?/g)].map((m) => m[0].replace(/\s+/g, ' ').slice(0, 220)))];
  check(!failures.length, `none of them trips the server${failures.length ? `: ${failures.length}, ${failures.slice(0, 8).join(' | ')}` : ''}`);
  const after = [];
  for (const p of ['', '/digest', '/learning', '/export-anki', '/export-csv', '/export-moodle', '/groups/draft', '/exams']) {
    const r = await ask('GET', `/api/rooms/${code}${p}`, undefined, teacher);
    if (r.status === 0 || r.status >= 500) after.push(`${p || '/'} ${r.status}`);
  }
  check(!after.length, `the class’s pages, exports and reports still open${after.length ? `: ${after.join(', ')}` : ''}`);
  const late = await join({ role: 'student', clientId: 'late', clientKey: 'key-late', name: 'Νέα' });
  check(late.got.some((m) => m.type === 'room:state'), 'and somebody new can join');
  const nameless = await join({ role: 'student', clientId: 'nameless' });
  check(nameless.got.some((m) => m.type === 'room:error'), 'whoever can’t be read when joining is told so');
  for (const s of [late, nameless]) s.close();
});
