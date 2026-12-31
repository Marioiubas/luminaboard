/**
 * The board as one teacher uses it for a whole lesson, on a touch screen: a hand resting on it, a
 * touch the system takes back, twenty full slides, writing while the internet is gone, the page
 * reloaded and the server restarted in the middle. Nothing written may be lost or changed.
 */
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { OUT, WebSocket, check, run, onExit, sleep, startServer, tmp } = require('./lib.cjs');
const PORT = 4194;
const URL0 = `http://localhost:${PORT}`;
const DATA_DIR = tmp('classroom-board');
onExit(() => fs.rmSync(DATA_DIR, { recursive: true, force: true }));

run(async () => {
  let server = await startServer(PORT, { DATA_DIR });
  const made = await (await fetch(`${URL0}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Βολές', subject: 'Φυσική', language: 'el' }) })).json();
  const code = made.room.code;
  const browser = await chromium.launch();
  onExit(() => browser.close());
  const ctx = await browser.newContext({ locale: 'el-GR', viewport: { width: 1440, height: 900 }, hasTouch: true });
  await ctx.addInitScript(([c, t]) => {
    sessionStorage.setItem(`luminaboard:teacher-token:${c}`, t);
    localStorage.setItem('luminaboard:teacher-checklist-dismissed', '1');
    localStorage.setItem('luminaboard:tour-seen:live-walkthrough-v1', '1');
    localStorage.setItem('lumina.lang', 'el');
  }, [code, made.teacherToken]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // What the server holds, as anyone who joins is shown it.
  const room = () => new Promise((ok, no) => {
    const ws = new WebSocket(`ws://localhost:${PORT}/ws`);
    const t = setTimeout(() => { ws.terminate(); no(new Error('no room state')); }, 6000);
    ws.on('open', () => ws.send(JSON.stringify({ type: 'room:join', roomCode: code, role: 'student', clientId: `look-${Math.random()}`, name: 'Look' })));
    ws.on('message', (d) => { const m = JSON.parse(String(d)); if (m.type === 'room:state') { clearTimeout(t); ws.close(); ok(m.room); } });
    ws.on('error', no);
  });
  const slide = async () => { const r = await room(); return r.pages.find((p) => p.id === r.currentPageId); };
  const open = async () => {
    await page.goto(`${URL0}/?role=teacher&room=${code}`);
    await page.waitForSelector('[data-board-surface] canvas', { timeout: 20000 });
    await sleep(700);
  };
  await open();
  const box = await page.locator('[data-board-surface]').first().boundingBox();
  const at = (x, y) => ({ x: Math.round(box.x + (x * box.width) / 1600), y: Math.round(box.y + (y * box.height) / 900) });
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([id, x, y]) => ({ id, ...at(x, y), radiusX: 5, radiusY: 5 })) });
  const pen = (type, x, y) => cdp.send('Input.dispatchMouseEvent', { type, ...at(x, y), button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'pen', force: 0.5 });
  /** How far a stroke strays from the straight line y = `y`. */
  const strays = (s, y) => Math.round(Math.max(...s.points.map((p) => Math.abs(p.y - y))));
  const strokes = async () => (await slide()).elements.filter((e) => e.kind === 'stroke');

  await page.keyboard.press('p');
  // 1. A finger writes; a second finger (or the hand) touches the screen meanwhile.
  await touch('touchStart', [1, 300, 200]);
  for (let i = 1; i <= 10; i++) await touch('touchMove', [1, 300 + i * 15, 200]);
  await touch('touchStart', [1, 450, 200], [2, 700, 600]);
  for (let i = 1; i <= 10; i++) await touch('touchMove', [1, 450 + i * 15, 200], [2, 700 + (i % 3) * 4, 600]);
  // Only the hand goes: a list with fewer touches lifts the others.
  await touch('touchMove', [1, 602, 200]);
  for (let i = 1; i <= 3; i++) await touch('touchMove', [1, 600 + i * 15, 200]);
  await touch('touchEnd');
  await sleep(500);
  let got = await strokes();
  const line = got.find((s) => Math.abs(s.points[0].x - 300) < 8 && Math.abs(s.points[0].y - 200) < 8);
  check(Boolean(line) && strays(line, 200) < 6 && line.points.at(-1).x > 580, `a line keeps its shape when the hand touches the screen (${got.map((s) => `${s.points.length} points, strays ${strays(s, 200)}`).join('; ') || 'nothing kept'})`);
  check(got.length === 1, `and the hand leaves no mark of its own (${got.length} lines)`);

  // 2. The hand rests first, then the pen writes.
  const before2 = (await strokes()).length;
  await touch('touchStart', [5, 900, 700]);
  await touch('touchMove', [5, 906, 704]);
  await pen('mousePressed', 300, 320);
  for (let i = 1; i <= 15; i++) {
    await pen('mouseMoved', 300 + i * 20, 320);
    if (i % 3 === 0) await touch('touchMove', [5, 906 + i, 704]);
  }
  await pen('mouseReleased', 600, 320);
  await touch('touchEnd');
  await sleep(500);
  got = (await strokes()).slice(before2);
  check(got.length === 1 && strays(got[0], 320) < 6, `the pen writes while the hand rests (${got.map((s) => `${s.points.length} points, strays ${strays(s, 320)}`).join('; ')})`);

  // 2b. A board that takes the pen for a finger: the hand comes down first, then the tip writes; a resting hand alone leaves nothing.
  await sleep(1200);
  const before2b = (await strokes()).length;
  await touch('touchStart', [11, 900, 760]);
  await touch('touchStart', [11, 900, 760], [12, 300, 380]);
  for (let i = 1; i <= 15; i++) await touch('touchMove', [11, 900 + (i % 4), 760], [12, 300 + i * 20, 380]);
  await touch('touchMove', [11, 900, 760]);
  await touch('touchEnd');
  await touch('touchStart', [13, 1000, 700]);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await sleep(500);
  got = (await strokes()).slice(before2b);
  check(got.length === 1 && strays(got[0], 380) < 6 && got[0].points[0].x < 310 && got[0].points.at(-1).x > 580, `the tip writes also when the hand came down first (${got.map((s) => `${s.points.length} points, strays ${strays(s, 380)}, from ${Math.round(s.points[0].x)} to ${Math.round(s.points.at(-1).x)}`).join('; ')})`);

  // 3. The system takes a touch back (a swipe from the edge, a notification).
  await sleep(1200);
  const before3 = (await strokes()).length;
  await touch('touchStart', [7, 300, 440]);
  for (let i = 1; i <= 10; i++) await touch('touchMove', [7, 300 + i * 20, 440]);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await sleep(400);
  got = (await strokes()).slice(before3);
  check(got.length === 1 && strays(got[0], 440) < 6, `what was written before a cancelled touch is kept (${got.length} lines)`);
  await page.mouse.move(at(900, 500).x, at(900, 500).y);
  await page.mouse.move(at(1200, 300).x, at(1200, 300).y, { steps: 6 });
  await page.mouse.down();
  await page.mouse.move(at(1300, 300).x, at(1300, 300).y, { steps: 6 });
  await page.mouse.up();
  await sleep(400);
  got = (await strokes()).slice(before3);
  check(got.length === 2 && strays(got[1], 300) < 6, `and the next line starts afresh (${got.map((s) => `${s.points.length} points`).join('; ')})`);
  await page.screenshot({ path: path.join(OUT, 'touch.png') });

  // 4. The internet goes while writing; the page is reloaded before it is back; then the server restarts.
  const draw = async (y) => {
    await page.mouse.move(at(300, y).x, at(300, y).y);
    await page.mouse.down();
    await page.mouse.move(at(700, y).x, at(700, y).y, { steps: 12 });
    await page.mouse.up();
  };
  const before4 = (await strokes()).length;
  await server.stop();
  await sleep(600);
  for (const y of [540, 580, 620]) await draw(y);
  await sleep(300);
  await page.screenshot({ path: path.join(OUT, 'offline.png') });
  server = await startServer(PORT, { DATA_DIR });
  for (let i = 0; i < 40 && (await strokes()).length < before4 + 3; i++) await sleep(300);
  got = await strokes();
  check(got.length === before4 + 3, `three lines written without a connection arrive when it is back (${got.length - before4} of 3)`);
  await draw(660);
  await page.reload();
  await page.waitForSelector('[data-board-surface] canvas', { timeout: 20000 });
  await sleep(1500);
  got = await strokes();
  check(got.length === before4 + 4, `a line written just before a reload is kept (${got.length - before4 - 3} of 1)`);

  // 5. A whole lesson: twenty slides, 350 lines of handwriting on the one in use.
  const ws = new WebSocket(`ws://localhost:${PORT}/ws`);
  await new Promise((r) => ws.on('open', r));
  const heard = [];
  ws.on('message', (d) => heard.push(JSON.parse(String(d))));
  ws.send(JSON.stringify({ type: 'room:join', roomCode: code, role: 'teacher', clientId: 'filler', name: 'T', teacherToken: made.teacherToken }));
  await sleep(500);
  const word = (n, row, col) => ({ id: `ink-${n}`, kind: 'stroke', tool: 'pen', color: '#0f172a', width: 3, opacity: 1, createdAt: Date.now(), points: Array.from({ length: 60 }, (_, i) => ({ x: 60 + col * 70 + i, y: 60 + row * 45 + Math.sin(i / 3) * 12 })), pressures: Array(60).fill(0.5) });
  for (let p = 0; p < 19; p++) ws.send(JSON.stringify({ type: 'board:page_add', title: `Διαφάνεια ${p + 2}`, background: 'grid' }));
  await sleep(1500);
  const all = await room();
  let n = 0;
  for (const pg of all.pages.slice(1)) {
    const lines = pg.id === all.currentPageId ? 350 : 60;
    for (let i = 0; i < lines; i++) ws.send(JSON.stringify({ type: 'board:stroke_end', pageId: pg.id, stroke: word(n++, Math.floor(i / 20) % 18, i % 20) }));
    await sleep(60);
  }
  await sleep(2500);
  const full = await room();
  const held = full.pages.slice(1).reduce((s, p) => s + p.elements.length, 0);
  check(full.pages.length === 20 && held === n, `a full lesson is kept whole (${full.pages.length} slides, ${held} of ${n} lines)`);
  await page.evaluate(() => {
    window.__f = [];
    let last = performance.now();
    const go = (t) => { window.__f.push(t - last); last = t; requestAnimationFrame(go); };
    requestAnimationFrame(go);
  });
  await page.keyboard.press('p');
  await page.evaluate(() => (window.__f.length = 0));
  await draw(850);
  const f = await page.evaluate(() => window.__f.slice().sort((a, b) => a - b));
  const p95 = Math.round(f[Math.floor(f.length * 0.95)] || 0);
  check(p95 < 120, `writing on the full slide stays smooth (95 of 100 frames within ${p95} ms)`);
  const t0 = Date.now();
  await page.reload();
  await page.waitForSelector('[data-board-surface] canvas', { timeout: 20000 });
  check(Date.now() - t0 < 8000, `the full lesson opens again in ${Date.now() - t0} ms`);
  await sleep(1500);
  const lines0 = (await slide()).elements.length;
  // The keyboard is set to Greek, as in a Greek class.
  const undo = () => page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ζ', code: 'KeyZ', ctrlKey: true, bubbles: true })));
  await page.keyboard.press('p');
  for (const y of [780, 800, 820]) await draw(y);
  await sleep(400);
  const drawn = (await slide()).elements.length;
  for (let i = 0; i < 3; i++) { await undo(); await sleep(250); }
  await sleep(400);
  const undone = (await slide()).elements.length;
  check(drawn === lines0 + 3 && undone === lines0, `undo takes back exactly the last three lines (${lines0} → ${drawn} → ${undone})`);
  await page.screenshot({ path: path.join(OUT, 'full.png') });
  check(server.memoryMb() < 420, `the server holds it in ${server.memoryMb()} MB`);
  check(errors.length === 0, `no page errors${errors.length ? `: ${errors[0].slice(0, 200)}` : ''}`);
  ws.close();
});
