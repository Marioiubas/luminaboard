/**
 * The built app on one server whose address list names only the other site, as on the live server:
 * its own page must open there (it once came up blank), a student downloads little, screens load
 * when needed, and the class comes back by itself after a restart.
 */
const fs = require('node:fs');
const { chromium } = require('playwright');
const { OUT, WebSocket, check, run, onExit, sleep, startServer, tmp } = require('./lib.cjs');
const PORT = 4111;
const URL0 = `http://localhost:${PORT}`;
const DATA_DIR = tmp('restart');
onExit(() => fs.rmSync(DATA_DIR, { recursive: true, force: true }));
let server;
const start = async () => (server = await startServer(PORT, { DATA_DIR, ALLOWED_ORIGINS: 'https://luminaboard-two.vercel.app' }));
const stop = () => server.stop();

run(async () => {
  await start();
  const made = await (await fetch(`${URL0}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Βολές', subject: 'Φυσική', language: 'el' }) })).json();
  const code = made.room.code;
  const browser = await chromium.launch();
  onExit(() => browser.close());
  const page = async (opts = {}) => {
    const ctx = await browser.newContext({ locale: 'el-GR', viewport: { width: 1360, height: 850 }, ...opts });
    const p = await ctx.newPage();
    p.js = []; p.errors = [];
    p.on('response', async (r) => { if (/\/assets\/.*\.js/.test(r.url())) p.js.push([r.url().split('/').pop(), (await r.body().catch(() => Buffer.alloc(0))).length]); });
    p.on('pageerror', (e) => p.errors.push(e.message));
    return p;
  };
  const kb = (p) => Math.round(p.js.reduce((n, [, s]) => n + s, 0) / 1000);

  const student = await page({ viewport: { width: 390, height: 844 } });
  await student.goto(`${URL0}/?role=student&room=${code}&name=${encodeURIComponent('Ελένη')}`);
  await student.waitForSelector('canvas', { timeout: 15000 });
  await sleep(500);
  check(!student.js.some(([n]) => /TeacherView|LandingPage|DashboardArtifact|^pdf-/.test(n)), `a student downloads ${kb(student)} KB of code, without the teacher's tools: ${student.js.map(([n, s]) => `${n.replace(/-[^-]*$/, '')} ${Math.round(s / 1000)}`).join(', ')}`);

  const landing = await page();
  await landing.goto(URL0);
  await landing.waitForSelector('h1', { timeout: 15000 });
  await sleep(500);
  check(landing.errors.length === 0, `landing opens (${kb(landing)} KB of code)`);

  const teacher = await page();
  await teacher.addInitScript(([c, t]) => {
    localStorage.setItem('lumina.walkthrough.seen', '1');
    sessionStorage.setItem(`luminaboard:teacher-token:${c}`, t);
  }, [code, made.teacherToken]);
  await teacher.goto(`${URL0}/?role=teacher&room=${code}`);
  await teacher.waitForSelector('canvas', { timeout: 15000 }).catch(() => {});
  const joined = await teacher.locator('canvas').count();
  check(joined > 0, `teacher screen opens (${kb(teacher)} KB of code)`);

  // The restart: the class comes back by itself.
  await stop();
  await sleep(1200);
  await start();
  await sleep(5500);
  const st = await new Promise((ok) => {
    const ws = new WebSocket(`ws://localhost:${PORT}/ws`);
    ws.on('open', () => ws.send(JSON.stringify({ type: 'room:join', roomCode: code, role: 'teacher', clientId: 'probe', name: 'T', teacherToken: made.teacherToken })));
    ws.on('message', (d) => { const m = JSON.parse(d); if (m.type === 'room:state') { ok(m.room.students); ws.close(); } });
  });
  check(st.some((s) => s.name === 'Ελένη' && s.online), 'the student is back online after a server restart, without touching anything');

  // Files from an older version answer 404 instead of the page's HTML.
  const old = await fetch(`${URL0}/assets/TeacherView-old.js`);
  check(old.status === 404, `an old file is a 404 (${old.status})`);
  const cur = await fetch(`${URL0}/assets/${student.js[0][0]}`);
  check(/immutable/.test(cur.headers.get('cache-control') || ''), 'built files are cached for good');

  // A tab from before a deploy asks for a chunk that is gone: one reload fixes it.
  const stale = await page();
  let blocked = 0;
  await stale.route(/LandingPage-.*\.js/, (r) => (blocked++ === 0 ? r.fulfill({ status: 404, body: '' }) : r.continue()));
  await stale.goto(URL0);
  await stale.waitForSelector('h1', { timeout: 15000 }).catch(() => {});
  check((await stale.locator('h1').count()) > 0 && blocked >= 2, 'a missing screen file reloads once and works');

  check(student.errors.length + teacher.errors.length === 0, `no page errors ${[...student.errors, ...teacher.errors].join(' | ')}`);
  fs.mkdirSync(OUT, { recursive: true });
  await student.screenshot({ path: `${OUT}/student.png` });
  await teacher.screenshot({ path: `${OUT}/teacher.png` });
  await browser.close();
});
