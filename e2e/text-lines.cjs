// The lines of a text on the board: numbered, sorted, one taken out, added, covered or underlined where it
// really stands, by voice and with the buttons of a chosen text. No AI: every command is instant.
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
  const out = process.env.E2E_OUT || path.join(OUT, 'text-lines');
  fs.mkdirSync(out, { recursive: true });
  const server = await startServer(4180, {});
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

  const probe = new WebSocket(`${server.url.replace(/^http/, 'ws')}/ws?room=${room.code}`);
  await new Promise((r) => probe.on('open', r));
  probe.send(JSON.stringify({ type: 'room:join', roomCode: room.code, role: 'teacher', teacherToken, clientId: 'mover', name: 'Mover' }));
  await say('νέα διαφάνεια με τίτλο Λίστα');
  const listOn = (await slide()).id, list = async () => (await slide()).elements.find((el) => el.id === 'list-1')?.text ?? '';
  probe.send(JSON.stringify({ type: 'board:element_add', pageId: listOn, element: { id: 'list-1', kind: 'text', x: 200, y: 160, text: 'Φρούτα:\nμήλο\nσύκο\nαχλάδι\nκεράσι', color: '#0f172a', fontSize: 44, createdAt: Date.now() } }));
  await until(async () => (await slide()).elements.length === 1);
  await sleep(400);
  await say('αρίθμησε τις γραμμές');
  check('the lines are numbered, not the heading', await until(async () => (await list()) === 'Φρούτα:\n1. μήλο\n2. σύκο\n3. αχλάδι\n4. κεράσι'), await list());
  await say('βάλε τις γραμμές σε αλφαβητική σειρά');
  check('sorted, and numbered from the start', await until(async () => (await list()) === 'Φρούτα:\n1. αχλάδι\n2. κεράσι\n3. μήλο\n4. σύκο'), await list());
  await say('σβήσε τη δεύτερη γραμμή');
  check('the second line is gone, the numbers go on', await until(async () => (await list()) === 'Φρούτα:\n1. αχλάδι\n2. μήλο\n3. σύκο'), await list());
  await say('πρόσθεσε μια γραμμή: πορτοκάλι');
  check('one more line, with its number', await until(async () => (await list()).endsWith('\n4. πορτοκάλι')), await list());
  await say('κάλυψε την τελευταία γραμμή');
  const lid = await until(async () => (await slide()).elements.find((el) => el.cover));
  check('only the last line is covered', Boolean(lid) && lid.y1 > 160 + 3 * 50 && lid.y2 - lid.y1 < 80, JSON.stringify(lid));
  await say('υπογράμμισε την τρίτη γραμμή');
  const rule = await until(async () => (await slide()).elements.find((el) => el.markOf));
  check('the third line is underlined', Boolean(rule) && rule.y1 < lid.y1 && rule.y1 > 160 + 3.9 * 58 && rule.y1 < 160 + 4 * 58.08, JSON.stringify(rule));
  await page.screenshot({ path: path.join(out, '01-lines.png') });
  await sleep(300);
  await say('αναίρεση'); await say('αναίρεση');
  // By hand: the same two buttons on a chosen text.
  await page.keyboard.press('Escape');
  await page.keyboard.press('v');
  const canvas = await page.locator('canvas').first().boundingBox();
  await page.mouse.click(canvas.x + (260 / 1600) * canvas.width, canvas.y + (185 / 900) * canvas.height);
  await page.getByTestId('lines-bullets').click({ timeout: 5000 });
  check('bullets with a button', await until(async () => (await list()) === 'Φρούτα:\n• αχλάδι\n• μήλο\n• σύκο\n• πορτοκάλι'), await list());
  await page.screenshot({ path: path.join(out, '02-bullets.png') });
  await page.getByTestId('lines-bullets').click();
  check('pressed again, they go', await until(async () => (await list()) === 'Φρούτα:\nαχλάδι\nμήλο\nσύκο\nπορτοκάλι'), await list());
  await page.keyboard.press('Escape');
  // One by one: covered with the button, shown by voice from the top down; then two words as blanks.
  const covers = async () => (await slide()).elements.filter((el) => el.cover).sort((a, b) => a.y1 - b.y1);
  await page.mouse.click(canvas.x + (260 / 1600) * canvas.width, canvas.y + (185 / 900) * canvas.height);
  await page.getByTestId('lines-cover').click({ timeout: 5000 });
  const lids = await until(async () => { const c = await covers(); return c.length === 4 && c; });
  check('every point has its own cover, the heading none', Boolean(lids) && lids[0].y1 > 160 + 50, JSON.stringify(await covers()));
  await page.screenshot({ path: path.join(out, '03-covered.png') });
  await say('δείξε το επόμενο');
  check('the first of them is shown first', await until(async () => { const c = await covers(); return c.length === 3 && c[0].id === lids?.[1].id; }), JSON.stringify(await covers()));
  await say('δείξε την τρίτη γραμμή');
  check('the one that was asked for, and no other', await until(async () => { const c = await covers(); return c.length === 2 && !c.some((b) => b.id === lids?.[1].id); }), JSON.stringify(await covers()));
  await say('δείξε όλες τις γραμμές');
  check('then all the others', await until(async () => (await covers()).length === 0));
  await say('κρύψε τις λέξεις μήλο και πορτοκάλι');
  check('two words are blanks now', await until(async () => { const c = await covers(); return c.length === 2 && c.every((b) => b.y2 - b.y1 < 62); }), JSON.stringify(await covers()));
  await page.screenshot({ path: path.join(out, '04-blanks.png') });
  probe.close();
  check('no page errors', errors.length === 0, errors.join(' | '));
});
