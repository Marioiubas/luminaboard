// Items and cards that are made larger, moved or copied, and plain shapes asked for by voice: always in sight, never under the
// live panel or on top of something else. No AI key: every command here is understood by the rules.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const { OUT, check: tell, run, onExit, startServer, sleep, WebSocket } = require('./lib.cjs');

const check = (name, ok, detail = '') => tell(Boolean(ok), name + (detail && !ok ? `  (${detail})` : ''));
const SPEECH = () => {
  const recs = [];
  class FakeRec {
    constructor() { this.running = false; this.finals = []; recs.push(this); }
    start() { this.running = true; setTimeout(() => this.onstart && this.onstart(), 10); }
    stop() { this.running = false; setTimeout(() => this.onend && this.onend(), 10); }
    abort() { this.stop(); }
  }
  window.webkitSpeechRecognition = FakeRec; window.SpeechRecognition = FakeRec;
  window.__listening = () => recs.some((x) => x.running);
  window.__final = (text) => {
    const r = recs.filter((x) => x.running).slice(-1)[0];
    r.finals.push(text);
    r.onresult({ resultIndex: r.finals.length - 1, results: r.finals.map((t) => Object.assign([{ transcript: t }], { isFinal: true })) });
  };
};

run(async () => {
  const out = process.env.E2E_OUT || path.join(OUT, 'placing');
  fs.mkdirSync(out, { recursive: true });
  const server = await startServer(4186, {});
  const { room, teacherToken } = await (await fetch(`${server.url}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Μάθημα', subject: 'Μαθηματικά', background: 'white', language: 'el' }) })).json();
  const state = () => new Promise((resolve, reject) => {
    const ws = new WebSocket(`${server.url.replace(/^http/, 'ws')}/ws?room=${room.code}`);
    ws.on('open', () => ws.send(JSON.stringify({ type: 'room:join', roomCode: room.code, role: 'teacher', teacherToken, clientId: `probe-${Math.random().toString(36).slice(2)}`, name: 'Probe' })));
    ws.on('message', (d) => { const m = JSON.parse(String(d)); if (m.type === 'room:state') { ws.close(); resolve(m.room); } });
    ws.on('error', reject);
  });
  const until = async (find, ms = 8000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(80)) { const hit = await find(); if (hit) return hit; }
    return null;
  };
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  onExit(() => browser.close());
  const errors = [];
  const open = async (url, teacher, size) => {
    const context = await browser.newContext({ viewport: size, locale: 'el-GR', permissions: ['microphone'] });
    await context.addInitScript(([c, tok]) => {
      if (tok) sessionStorage.setItem(`luminaboard:teacher-token:${c}`, tok);
      for (const [k, v] of [['luminaboard:teacher-checklist-dismissed', '1'], ['luminaboard:tour-seen:live-walkthrough-v1', '1'], ['lumina.lang', 'el'], ['lumina.speechLang', 'el-GR'], ['lumina.realtimeAuto', '0']]) localStorage.setItem(k, v);
    }, [room.code, teacher ? teacherToken : '']);
    await context.addInitScript(SPEECH);
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(server.url + url);
    return page;
  };
  const page = await open(`/?role=teacher&room=${room.code}`, true, { width: 1440, height: 900 });
  await page.getByRole('button', { name: /^ζωντανό μάθημα$/i }).click({ timeout: 20_000 });
  await until(() => page.evaluate(() => window.__listening()));
  const toasts = page.locator('[aria-label="Φωνητικές εντολές"] > div');
  const say = async (words) => {
    await page.evaluate((t) => window.__final(`Λούμινα, ${t}`), words);
    const card = await until(async () => { const t = (await toasts.last().innerText({ timeout: 400 }).catch(() => '')).replace(/\s+/g, ' '); return t.includes(words) && t.length > words.length + 14 && !/…$/.test(t) ? t : null; });
    await sleep(250);
    return card || '';
  };
  const slide = async () => { const r = await state(); return r.pages.find((p) => p.id === r.currentPageId); };

  const cards = async () => { const r = await state(); return r.pinnedWidgets.filter((w) => w.pageId === r.currentPageId); };
  const items = async () => (await slide()).elements;
  const shot = (name) => page.screenshot({ path: path.join(out, `${name}.png`) });

  const box = (e) => (e.kind === 'shape' ? { x: Math.min(e.x1, e.x2), y: Math.min(e.y1, e.y2), w: Math.abs(e.x2 - e.x1), h: Math.abs(e.y2 - e.y1) } : { x: e.x, y: e.y, w: e.width ?? (e.text || '').length * (e.fontSize || 20) * 0.45, h: e.height ?? (e.fontSize || 20) });
  const over = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 6 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 6;
  const inSight = (e) => { const b = box(e); return b.x >= 0 && b.y >= 0 && b.x + b.w <= 1600 && b.y + b.h <= 900 && !over(b, { x: 0, y: 806, w: 596, h: 94 }); };
  /** Everything on the slide in sight and nothing on top of anything else. */
  const tidy = (all) => all.every(inSight) && all.every((a, i) => all.slice(i + 1).every((b) => !over(box(a), box(b))));
  const told = (all) => JSON.stringify(all.map((e) => [e.text || e.shapeType || e.kind, box(e)]));
  const once = (find) => until(async () => { const all = await items(); return find(all) ? all : null; });
  const drawing = (all) => all.find((e) => e.kind === 'diagram');

  await say('σχεδίασε ένα τρίγωνο με πλευρές 3, 4, 5');
  await say('γράψε Άσκηση 1');
  const start = await once((all) => all.length === 2);
  check('a drawing and a title, apart', start && tidy(start), start && told(start));
  await say('κάνε το τρίγωνο πιο μεγάλο');
  const larger = await once((all) => drawing(all).width > drawing(start).width);
  check('made larger: over the live panel and clear of the title', larger && tidy(larger), told(larger || await items()));
  await shot('1-larger');
  await say('αναίρεση');
  await once((all) => drawing(all).width === drawing(start).width);
  const said = await say('αντέγραψε το τρίγωνο');
  const two = await once((all) => all.filter((e) => e.kind === 'diagram').length === 2);
  check('a copy where there is little room: both smaller, side by side', two && tidy(two), `${said} ${told(two || await items())}`);
  await shot('2-copy');
  await say('αναίρεση');
  const back = await once((all) => all.length === 2 && drawing(all).width === drawing(start).width);
  check('one undo takes the copy back and the first is as it was', back && drawing(back).x === drawing(start).x, told(back || await items()));

  await say('νέα διαφάνεια');
  await once((all) => all.length === 0);
  await say('βάλε έναν κόκκινο κύκλο κάτω αριστερά');
  await say('βάλε ένα τετράγωνο');
  await say('σχεδίασε ένα μπλε βέλος προς τα πάνω');
  await say('βάλε ένα πλαίσιο που λέει Μάζα πάνω δεξιά');
  const shapes = await once((all) => all.length === 5), [circle, square, arrow, frame, word] = shapes || await items();
  check('four shapes at once, all in sight', shapes && tidy([circle, square, arrow, frame]), told(await items()));
  check('the circle is red and at the bottom left', circle?.shapeType === 'ellipse' && circle.color === '#dc2626' && box(circle).x < 200 && box(circle).y > 400, told([circle]));
  check('a square has equal sides', square && box(square).w === box(square).h, told([square]));
  check('the arrow points up', arrow?.shapeType === 'arrow' && arrow.y2 < arrow.y1 && arrow.x1 === arrow.x2, JSON.stringify(arrow));
  check('the words are inside the frame', word?.text === 'Μάζα' && over(box(word), box(frame)) && box(frame).x > 1000, told([frame, word]));
  await shot('3-shapes');

  await say('νέα διαφάνεια');
  await once((all) => all.length === 0);
  await say('βάλε ένα κίτρινο αυτοκόλλητο που λέει Εργασία πάνω αριστερά');
  await say('Ωραία, τώρα βάλε τρία αυτοκόλλητα που λένε Στερεό, Υγρό και Αέριο παρακαλώ');
  await say('γράψε στον πίνακα Καταστάσεις με μεγάλα κόκκινα γράμματα πάνω δεξιά');
  await say('σχεδίασε έναν κύκλο και ένα βέλος προς τα κάτω');
  const many = await once((all) => all.length === 7), words = (many || await items()).filter((e) => e.kind === 'text');
  check('each note says only its own words', JSON.stringify(words.map((e) => e.text)) === JSON.stringify(['Εργασία', 'Στερεό', 'Υγρό', 'Αέριο', 'Καταστάσεις']), told(words));
  check('the first note is at the top left, the heading red at the top right', words[0] && box(words[0]).x < 200 && box(words[0]).y < 200 && words[4]?.color === '#dc2626' && box(words[4]).x > 900 && box(words[4]).y < 200, told(words));
  const row = words.slice(1, 4).map(box);
  check('the three notes in a row, in the order said', row.length === 3 && row.every((b, i) => Math.abs(b.y - row[0].y) < 3 && (!i || b.x > row[i - 1].x + row[i - 1].w)), told(words));
  check('two shapes from one sentence, and nothing on top of anything', many && tidy(many), told(await items()));
  await shot('4-notes');

  await say('άνοιξε το πείραμα με το εκκρεμές');
  await until(async () => (await cards()).length === 1);
  await say('βάλε δίπλα ένα ακόμα ίδιο πείραμα');
  await until(async () => (await cards()).length === 2);
  const from = (await state()).currentPageId, answer = await say('βάλε έναν κύκλο');
  const other = await until(async () => { const r = await state(), p = r.pages.find((x) => x.id === r.currentPageId); return r.currentPageId !== from && p.elements.length === 1 ? p : null; });
  check('experiments fill the slide: the shape is on a new one, and she says so', other && /σε νέα/.test(answer), answer);
  await say('αναίρεση');
  check('undo takes the new slide back', await until(async () => { const r = await state(); return r.currentPageId === from && !r.pages.some((p) => p.id === other?.id); }));
  await shot('5-experiments');
  check('no page errors', !errors.length, errors.join(' | '));
});
