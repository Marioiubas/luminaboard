// Items called by what they are: "the second formula", "both formulas", "the title". Two formulas change places, one made
// bigger pushes the next down, a cover goes where its formula goes. No AI key: the rules understand every command here.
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
  const out = process.env.E2E_OUT || path.join(OUT, 'by-name');
  fs.mkdirSync(out, { recursive: true });
  const server = await startServer(4193, {});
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

  const told = (all) => JSON.stringify(all.map((e) => [e.text || e.latex || e.shapeType, e.x ?? e.x1, e.y ?? e.y1]));
  const once = (find) => until(async () => { const all = await items(); return find(all) ? all : null; });

  const middle = (s) => ({ x: (s.x1 + s.x2) / 2, y: (s.y1 + s.y2) / 2 });
  await say('βάλε τίτλο Ενέργεια');
  await say('γράψε τον τύπο της κινητικής ενέργειας');
  await say('γράψε τον τύπο της δυναμικής ενέργειας');
  const start = await once((all) => all.filter((e) => e.kind === 'math').length === 2) || await items();
  const [one, two] = start.filter((e) => e.kind === 'math'), title = start.find((e) => e.kind === 'text');
  const of = (all, e) => all.find((x) => x.id === e.id), frame = (all, e) => all.find((x) => x.markOf?.id === e.id), cover = (all) => all.find((x) => x.cover);
  await say('βάλε και τους δύο τύπους σε πλαίσιο');
  check('a frame around each formula', await once((all) => frame(all, one) && frame(all, two)), told(await items()));
  await say('κάνε τον πρώτο τύπο μεγαλύτερο');
  const grown = await once((all) => of(all, one).fontSize > one.fontSize && of(all, two).y > two.y);
  check('a bigger formula stays in its place and the next one goes down', grown && of(grown, one).x === one.x && of(grown, one).y === one.y && of(grown, two).x === two.x, told(await items()));
  const framed = await once((all) => { const [f, g] = [frame(all, one), frame(all, two)]; return f && g && Math.max(f.y1, f.y2) <= Math.min(g.y1, g.y2) + 4; });
  check('and their frames do not cross', framed, told(await items()));
  await shot('1-frames');
  await say('αναίρεση');
  check('one undo: its size and the place of the next', await once((all) => of(all, one).fontSize === one.fontSize && of(all, two).y === two.y), told(await items()));
  await say('κρύψε τον δεύτερο τύπο');
  const hidden = await once((all) => cover(all));
  check('a cover on the second', hidden && Math.abs(middle(cover(hidden)).y - middle(frame(hidden, two)).y) < 20, told(await items()));
  await say('αντιμετάθεσε τους δύο τύπους');
  const swapped = await once((all) => of(all, two).y === one.y && of(all, one).y > one.y + 40);
  check('two formulas, one under the other, change places', swapped, told(await items()));
  const followed = await once((all) => Math.abs(middle(cover(all)).y - middle(frame(all, two)).y) < 20 && Math.abs(middle(frame(all, one)).y - of(all, one).y) < 90);
  check('the cover and the frames go with them', followed, told(await items()));
  await shot('2-swapped');
  await say('βάλε τον τίτλο αριστερά');
  check('the title goes left at the top', await once((all) => of(all, title).x < 100 && of(all, title).y < 120), told(await items()));
  await say('κεντράρισε τον τίτλο');
  check('and back to the middle of its line', await once((all) => of(all, title).x > 500 && of(all, title).y < 120), told(await items()));
  await say('κάνε τους τύπους μπλε');
  check('both formulas in blue', await once((all) => of(all, one).color === of(all, two).color && of(all, one).color !== one.color), told(await items()));
  check('no page errors', !errors.length, errors.join(' | '));
});
