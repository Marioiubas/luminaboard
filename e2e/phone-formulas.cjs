// Formulas on a small board: a phone shows them as large as the slide counts on, so none covers the next one.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const { OUT, check, run, onExit, startServer, sleep, WebSocket } = require('./lib.cjs');

run(async () => {
  const out = path.join(process.env.E2E_OUT || OUT, 'phone-formulas');
  fs.mkdirSync(out, { recursive: true });
  const server = await startServer(4183);
  const browser = await chromium.launch();
  onExit(() => browser.close());
  const { room, teacherToken } = await (await fetch(`${server.url}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Μάθημα', subject: 'Φυσική', background: 'white', language: 'el' }) })).json();
  const ws = new WebSocket(`${server.url.replace('http', 'ws')}/ws`);
  onExit(() => ws.close());
  await new Promise((done) => ws.on('open', done));
  ws.send(JSON.stringify({ type: 'room:join', roomCode: room.code, role: 'teacher', clientId: 't-1', name: 'Άννα', teacherToken }));
  await sleep(500);
  const add = (element) => ws.send(JSON.stringify({ type: 'board:element_add', pageId: room.currentPageId, element: { color: '#111111', createdAt: 1, ...element } }));
  [36, 28, 24].forEach((fontSize, i) => add({ id: `m${i}`, kind: 'math', x: 60, y: 60 + i * 180, latex: 's = \\frac{v_0^2 \\sin 2\\theta}{g}', label: 'Βεληνεκές', fontSize }));

  for (const [name, width, height] of [['phone', 390, 844], ['laptop', 1280, 800]]) {
    const page = await (await browser.newContext({ viewport: { width, height }, isMobile: name === 'phone', hasTouch: name === 'phone' })).newPage();
    await page.addInitScript(() => localStorage.setItem('lumina.lang', 'el'));
    await page.goto(`${server.url}/?role=student&room=${room.code}&name=Νίκος`);
    await page.waitForFunction(() => document.querySelectorAll('.katex-display').length === 3);
    await sleep(500);
    const boxes = await page.$$eval('.katex-display', (all) => all.map((k) => { const b = k.closest('.shadow-surface').getBoundingClientRect(); return { top: b.top, bottom: b.bottom }; }).sort((a, b) => a.top - b.top));
    check(boxes.every((b, i) => !i || b.top >= boxes[i - 1].bottom), `${name}: three formulas one under the other, none over the next (${boxes.map((b) => `${Math.round(b.top)}–${Math.round(b.bottom)}`).join(', ')})`);
    await page.screenshot({ path: path.join(out, `${name}.png`) });
    await page.context().close();
  }
});
