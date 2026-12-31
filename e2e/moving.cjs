// Items moved by voice from where they are: next to one another, a little, two that change places; signs beside a text,
// lines between two of them, numbers in front of the lines. No AI key: every command here is understood by the rules.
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
  const out = process.env.E2E_OUT || path.join(OUT, 'moving');
  fs.mkdirSync(out, { recursive: true });
  const server = await startServer(4189, {});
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

  const named = async (text) => (await items()).find((e) => e.text === text);
  await say('γράψε αριστερά Υπέρ και δεξιά Κατά');
  const [pro, con] = await once((all) => all.length === 2) || await items();
  await say('αντιμετάθεσε το Υπέρ και το Κατά');
  const swapped = await once((all) => all.find((e) => e.id === pro.id).x === con.x && all.find((e) => e.id === con.id).x === pro.x);
  check('two texts change places', swapped, told(await items()));
  await say('αναίρεση');
  check('one undo puts both back', await once((all) => all.find((e) => e.id === pro.id).x === pro.x && all.find((e) => e.id === con.id).x === con.x), told(await items()));
  await say('κατέβασε λίγο το Κατά');
  check('a little lower, not at the bottom', await once((all) => { const e = all.find((x) => x.id === con.id); return e.y === con.y + 80 && e.x === con.x; }), told(await items()));
  await say('βάλε το Κατά κάτω από το Υπέρ');
  const under = await once((all) => { const e = all.find((x) => x.id === con.id); return Math.abs(e.x - pro.x) < 8 && e.y > pro.y + 20 && e.y < pro.y + 90; });
  check('one under the other, in line', under && tidy(under), told(await items()));
  await say('βάλε το Κατά δίπλα στο Υπέρ');
  check('and next to it', await once((all) => { const e = all.find((x) => x.id === con.id); return e.x > pro.x + 40 && e.x < pro.x + 200 && Math.abs(e.y - pro.y) < 12; }), told(await items()));
  await say('μετακίνησε το Κατά δεξιά');
  await once((all) => all.find((x) => x.id === con.id).x > 1200);
  await say('βάλε ένα τικ δίπλα στο Υπέρ');
  await say('βάλε ένα Χ δίπλα στο Κατά');
  const tick = await until(() => named('✓')), cross = await until(() => named('✗'));
  check('a tick beside the one, a cross beside the other', tick && cross && Math.abs(tick.y - pro.y) < 40 && tick.x < pro.x + 200 && tick.color !== cross.color && tidy(await items()), told(await items()));
  await say('ένωσε το Υπέρ με το Κατά με μια μπλε γραμμή');
  const joined = await until(async () => (await items()).find((e) => e.shapeType === 'line'));
  check('a line from one to the other', joined && Math.abs(joined.x2 - joined.x1) > 600, JSON.stringify(joined));
  await say('γράψε πάνω στη γραμμή ζυγίζω');
  const onLine = await until(() => named('Ζυγίζω').then(async (e) => e || named('ζυγίζω')));
  const mid = joined && (joined.x1 + joined.x2) / 2, at = onLine && box(onLine);
  const yAt = (x) => joined.y1 + ((x - joined.x1) / (joined.x2 - joined.x1)) * (joined.y2 - joined.y1);
  check('words on the line are right over its middle', at && Math.abs(at.x + at.w / 2 - mid) < 60 && yAt(at.x) - at.y - at.h > 0 && yAt(at.x) - at.y - at.h < 60, told(await items()));
  check('the line stops before the cross', cross && Math.max(joined.x1, joined.x2) <= cross.x, JSON.stringify(joined));
  await shot('1-moved');
  await say('σβήσε όλα εκτός από το Υπέρ');
  const asks = page.getByRole('button', { name: /^(?:Ναι|Επιβεβαίωση)/ }).first();
  await until(async () => (await items()).length === 1 || (await asks.isVisible().catch(() => false)), 4000);
  if ((await items()).length > 1) await say('ναι');
  check('only that one stays', await once((all) => all.length === 1 && all[0].id === pro.id), told(await items()));
  await say('γράψε κάτω από το Υπέρ φθηνό');
  await say('γράψε κάτω από το Υπέρ γρήγορο');
  await once((all) => all.length === 3);
  await say('αρίθμησε τις γραμμές');
  check('the lines get their numbers', await once((all) => all.map((e) => e.text).join('|') === '1. Υπέρ|2. Φθηνό|3. Γρήγορο'), told(await items()));
  await shot('2-numbers');
  check('no page errors', !errors.length, errors.join(' | '));
});
