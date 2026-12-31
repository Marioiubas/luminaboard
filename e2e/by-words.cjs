// A list of pros and cons made by voice: two headings at the top, lines under each, and every text called by its own words
// («κύκλωσε το Υπέρ», «γράψε φθηνό κάτω από το Υπέρ»). No AI key: every command here is understood by the rules.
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
  const out = process.env.E2E_OUT || path.join(OUT, 'by-words');
  fs.mkdirSync(out, { recursive: true });
  const server = await startServer(4188, {});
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

  await say('γράψε αριστερά Υπέρ και δεξιά Κατά');
  const heads = await once((all) => all.length === 2), [pro, con] = heads || await items();
  check('two headings at the top, each at the start of its half', heads && pro.text === 'Υπέρ' && con.text === 'Κατά' && box(pro).y < 140 && Math.abs(box(pro).y - box(con).y) < 3 && box(pro).x < 300 && box(con).x > 800 && box(con).x < 1000, told(await items()));
  await say('γράψε φθηνό κάτω από το Υπέρ');
  await say('γράψε κάτω από το Υπέρ γρήγορο');
  await say('γράψε κάτω από το Υπέρ εύκολο στη χρήση και αθόρυβο');
  await say('γράψε ακριβό κάτω από το Κατά');
  const lists = await once((all) => all.length === 6), [, , cheap, fast, easy, dear] = lists || await items();
  check('the lines say only their own words', lists && [cheap, fast, easy, dear].map((e) => e.text).join('|') === 'Φθηνό|Γρήγορο|Εύκολο στη χρήση και αθόρυβο|Ακριβό', told(await items()));
  check('one under the other, in line with their heading', lists && [cheap, fast, easy].every((e, i, all) => Math.abs(e.x - pro.x) < 8 && e.y > (i ? all[i - 1] : pro).y + 20) && Math.abs(dear.x - con.x) < 8 && dear.y > con.y + 20, told(await items()));
  check('nothing on top of anything', lists && tidy(lists), told(await items()));
  await shot('1-lists');

  await say('κάνε το Υπέρ πράσινο και το Κατά κόκκινο');
  const colours = await once((all) => all[0].color !== pro.color && all.find((e) => e.id === con.id).color !== con.color);
  check('each heading in its colour, and nothing else', colours && colours.find((e) => e.id === pro.id).color !== colours.find((e) => e.id === con.id).color && colours.find((e) => e.id === cheap.id).color === cheap.color, JSON.stringify((await items()).map((e) => [e.text, e.color])));
  await say('κύκλωσε το Υπέρ');
  const ring = await until(async () => (await items()).find((e) => e.markOf));
  check('a circle around it', ring?.markOf?.id === pro.id || ring?.markOf?.of === pro.id || Object.values(ring?.markOf ?? {}).includes(pro.id), JSON.stringify(ring));
  await say('βάλε ένα βέλος από το Υπέρ στο Κατά');
  const arrow = await until(async () => (await items()).find((e) => e.kind === 'shape' && e.shapeType === 'arrow'));
  check('an arrow from one to the other', arrow && arrow.x1 < arrow.x2 && arrow.x1 >= box(pro).x + box(pro).w - 20 && arrow.x2 <= box(con).x + 6, JSON.stringify(arrow));
  await shot('2-marks');
  await say('αναίρεση');
  await until(async () => !(await items()).some((e) => e.shapeType === 'arrow'));
  await say('άλλαξε το Κατά σε Μειονεκτήματα');
  check('its words changed, in its place', await until(async () => (await items()).some((e) => e.id === con.id && e.text === 'Μειονεκτήματα' && Math.abs(e.x - con.x) < 3)), told(await items()));
  await say('βάλε τίτλο Πυρηνική ενέργεια');
  const titled = await once((all) => all.some((e) => e.text === 'Πυρηνική ενέργεια')), title = titled?.find((e) => e.text === 'Πυρηνική ενέργεια');
  check('a title above everything, larger than the rest, on nothing', title && box(title).y + box(title).h <= box(pro).y + 6 && title.fontSize > pro.fontSize && tidy(titled.filter((e) => !e.markOf)), told(await items()));
  await shot('3-title');
  await say('σβήσε το Υπέρ και τα Μειονεκτήματα');
  check('both headings deleted, the lines stay', await once((all) => !all.some((e) => e.id === pro.id || e.id === con.id) && all.some((e) => e.id === cheap.id)), told(await items()));
  await say('αναίρεση');
  check('one undo brings both back', await once((all) => all.some((e) => e.id === pro.id) && all.some((e) => e.id === con.id)), told(await items()));
  check('no page errors', !errors.length, errors.join(' | '));
});
