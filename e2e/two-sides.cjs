// Lists of two sides: what is asked for under a heading goes under it, "three pros and three cons" side by side, a gap to fill in,
// and words that say how something is written, never copied onto the board. The AI is a stand-in (fake-ai.mjs).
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
  const out = process.env.E2E_OUT || path.join(OUT, 'two-sides');
  fs.mkdirSync(out, { recursive: true });
  const server = await startServer(4191, { ANTHROPIC_API_KEY: 'test-key', NODE_OPTIONS: `--import ${path.join(__dirname, 'fake-ai.mjs')}` });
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

  const box = (e) => (e.kind === 'shape' ? { x: Math.min(e.x1, e.x2), y: Math.min(e.y1, e.y2), w: Math.abs(e.x2 - e.x1), h: Math.abs(e.y2 - e.y1) } : { x: e.x, y: e.y, w: e.width ?? Math.max(...(e.text || '').split('\n').map((l) => l.length)) * (e.fontSize || 20) * 0.45, h: e.height ?? (e.text || '').split('\n').length * (e.fontSize || 20) * 1.25 });
  const over = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 6 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 6;
  const inSight = (e) => { const b = box(e); return b.x >= 0 && b.y >= 0 && b.x + b.w <= 1600 && b.y + b.h <= 900 && !over(b, { x: 0, y: 806, w: 596, h: 94 }); };
  /** Everything on the slide in sight and nothing on top of anything else. */
  const tidy = (all) => all.every(inSight) && all.every((a, i) => all.slice(i + 1).every((b) => !over(box(a), box(b))));
  const told = (all) => JSON.stringify(all.map((e) => [e.text || e.shapeType || e.kind, box(e)]));
  const once = (find) => until(async () => { const all = await items(); return find(all) ? all : null; });
  const drawing = (all) => all.find((e) => e.kind === 'diagram');

  await say('γράψε αριστερά Αίτια και δεξιά Συνέπειες');
  await once((all) => all.length === 2);
  await say('βάλε τίτλο Γαλλική Επανάσταση');
  await say('γράψε κάτω από τις Συνέπειες επανάσταση');
  await once((all) => all.length === 4);
  await say('γράψε δύο παραδείγματα κάτω από τις Συνέπειες');
  const under = await once((all) => all.length === 6), head = (under || await items()).find((e) => e.text === 'Συνέπειες'), two = (under || []).filter((e) => /^Παράδειγμα/.test(e.text));
  check('two examples from the AI are under their heading, one under the other', two.length === 2 && two.every((e) => Math.abs(e.x - head.x) < 8 && e.y > head.y + 60) && two[1].y > two[0].y + 40 && tidy(under), told(await items()));
  await shot('1-under');
  const find = (all, text) => all.find((e) => e.text === text), was = await items(), left = find(was, 'Αίτια');
  await say('βάλε ένα Χ δίπλα στα Αίτια');
  await say('ένωσε τα Αίτια με τις Συνέπειες με μια μπλε γραμμή');
  const joined = await once((all) => all.some((e) => e.shapeType === 'line')) || await items(), cross = find(joined, '✗'), line = joined.find((e) => e.shapeType === 'line');
  check('the line starts after the cross, not through it', cross && line && Math.min(line.x1, line.x2) >= cross.x + cross.fontSize * 0.5, told(joined));
  await shot('1b-line');
  await say('σβήσε τη γραμμή');
  check('«σβήσε τη γραμμή» takes the line, not a line of writing', await once((all) => !all.some((e) => e.shapeType === 'line') && all.length === was.length + 1), told(await items()));
  await say('αντιμετάθεσε τα Αίτια με τις Συνέπειες');
  const swapped = await once((all) => find(all, 'Αίτια').x > 800 && all.filter((e) => /^(?:Παράδειγμα|Επανάσταση)/.test(e.text)).every((e) => e.x < 200)) || await items();
  check('two headings change places with the lists under them', find(swapped, 'Συνέπειες').x === left.x && swapped.filter((e) => /^(?:Παράδειγμα|Επανάσταση)/.test(e.text)).every((e) => Math.abs(e.x - left.x) < 8), told(swapped));
  check('and the cross stays beside its word', find(swapped, '✗').x > find(swapped, 'Αίτια').x && find(swapped, '✗').x < find(swapped, 'Αίτια').x + 200, told(swapped));
  await shot('1c-swapped');
  await say('αναίρεση');
  check('one undo puts it all back', await once((all) => was.every((e) => { const now = all.find((x) => x.id === e.id); return now && now.x === e.x && now.y === e.y; })), told(await items()));
  await say('πήγαινε σε νέα διαφάνεια');
  await once((all) => all.length === 0);
  await say('γράψε τρία υπέρ και τρία κατά των φωτοβολταϊκών');
  const lists = await once((all) => all.length === 2);
  check('the two lists are side by side, at the same height', lists && lists[0].x < 200 && lists[1].x > 800 && Math.abs(lists[0].y - lists[1].y) < 4 && tidy(lists), told(await items()));
  await shot('2-sides');
  await say('πήγαινε σε νέα διαφάνεια');
  await once((all) => all.length === 0);
  await say('write three pros and three cons of electric cars');
  const cars = await once((all) => all.length === 2);
  check('and when they come line by line', cars && cars[0].x < 200 && cars[1].x > 800 && Math.abs(cars[0].y - cars[1].y) < 4 && tidy(cars), told(await items()));
  await shot('2-sides-by-line');
  await say('πήγαινε σε νέα διαφάνεια');
  await once((all) => all.length === 0);
  await say('γράψε Η πρωτεύουσα της Γαλλίας είναι κενό');
  await say('γράψε το π με πέντε δεκαδικά');
  const gap = await once((all) => all.length === 2);
  check('a gap to fill in, and π with its decimals', gap && /είναι _____$/.test(gap[0].text) && /3\{?,\}?14159/.test(gap[1].latex), JSON.stringify(gap));
  await shot('3-gap');
  await say('πήγαινε σε νέα διαφάνεια');
  await once((all) => all.length === 0);
  await say('γράψε το σύνολο Α με στοιχεία 1, 2 και 3');
  await once((all) => all.length === 1);
  const set = await until(async () => { const t = await page.locator('.katex-html').last().innerText().catch(() => ''); return /1/.test(t) && t; });
  check('a set is shown with its braces', /\{\s*1/.test((set || '').replace(/\s+/g, ' ')), JSON.stringify(set));
  await say('γράψε μήλο, αχλάδι και μπανάνα σε λίστα');
  check('a list is a list', await once((all) => all.some((e) => e.text === '• Μήλο\n• Αχλάδι\n• Μπανάνα')), told(await items()));
  await say('πήγαινε σε νέα διαφάνεια');
  await once((all) => all.length === 0);
  await say('γράψε Η ορμή είναι διάνυσμα');
  await say('γράψε Κιλά ανά δευτερόλεπτο');
  await once((all) => all.length === 2);
  await say('γράψε το πιο απλά');
  const plain = await once((all) => all.some((e) => /γινόμενο/.test(e.text || ''))) || await items();
  check('new words stay on the board and push down the line under them', plain.length === 2 && plain[0].text.includes('\n') && !plain[0].text.includes('\u20D7') && tidy(plain) && plain[1].y > plain[0].y + 60, told(plain));
  await shot('3b-reworded');
  await say('αναίρεση');
  check('and one undo brings both back', await once((all) => all.length === 2 && all[0].text === 'Η ορμή είναι διάνυσμα' && all[1].y < plain[1].y), told(await items()));
  await say('γράψε ΠΡΟΣΟΧΗ');
  await say('βάλε το ΠΡΟΣΟΧΗ σε πλαίσιο');
  const framed = await once((all) => all.some((e) => e.shapeType === 'rect'));
  check('a word in capitals fits in its frame', framed, told(await items()));
  await shot('4-set');
  check('no page errors', !errors.length, errors.join(' | '));
});
