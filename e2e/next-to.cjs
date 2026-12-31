// Notes, shapes, words and formulas asked for next to a named item or next to the open experiment: there they go, with their own
// words only, and the experiment makes room. No AI key: every command here is understood by the rules.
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
  const out = process.env.E2E_OUT || path.join(OUT, 'next-to');
  fs.mkdirSync(out, { recursive: true });
  const server = await startServer(4187, {});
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

  const middle = (e) => { const b = box(e); return { x: b.x + b.w / 2, y: b.y + b.h / 2 }; };
  await say('βάλε ένα τρίγωνο στο κέντρο');
  await say('σχεδίασε έναν μικρό κύκλο δίπλα στο τρίγωνο');
  await say('βάλε ένα κίτρινο αυτοκόλλητο που λέει Εργασία κάτω από το τρίγωνο');
  const near = await once((all) => all.length === 3), [tri, small, note] = near || await items();
  check('a circle next to the triangle, at its height', near && small.shapeType === 'ellipse' && Math.abs(middle(small).y - middle(tri).y) < 140 && (box(small).x >= box(tri).x + box(tri).w || box(small).x + box(small).w <= box(tri).x), told(await items()));
  check('the note is under the triangle and says only its own words', note?.text === 'Εργασία' && box(note).y >= box(tri).y + box(tri).h - 2 && Math.abs(middle(note).x - middle(tri).x) < 200, told(await items()));
  check('nothing on top of anything', near && tidy(near), told(await items()));
  await shot('1-item');

  await say('άνοιξε το πείραμα με το εκκρεμές');
  const lab = await until(async () => (await cards())[0]);
  await once((all) => all.length === 0);
  await say('γράψε δίπλα στο πείραμα τον τύπο της περιόδου');
  await say('γράψε τη λέξη Περίοδος δίπλα στο πείραμα');
  await say('βάλε ένα αυτοκόλλητο που λέει Μήκος δίπλα στο πείραμα');
  const beside = await once((all) => all.length === 3), [formula, word, sticky] = beside || await items(), card = (await cards())[0];
  check('the formula is the one of the open experiment', formula?.latex && /T\s*=\s*2\s*\\pi/.test(formula.latex), JSON.stringify(formula));
  check('the word and the note without the place', word?.text === 'Περίοδος' && sticky?.text === 'Μήκος' && Boolean(sticky?.boxColor), told(await items()));
  const free = (e) => { const b = box(e), c = { x: card.x, y: card.y, w: card.width, h: card.height }; return !over(b, c) && b.x >= 0 && b.y >= 0 && b.x + b.w <= 1600 && b.y + b.h <= 900; };
  check('all three beside the experiment, on the same slide', beside && tidy(beside) && beside.every(free), `${JSON.stringify(card)} ${told(await items())}`);
  await shot('2-experiment');
  await say('σχεδίασε ένα κόκκινο βέλος δίπλα στο πείραμα');
  const arrow = await once((all) => all.length === 4), now = (await cards())[0];
  check('an arrow beside it too', arrow && arrow[3].shapeType === 'arrow' && !over(box(arrow[3]), { x: now.x, y: now.y, w: now.width, h: now.height }), `${JSON.stringify(now)} ${told(await items())}`);
  await shot('3-arrow');
  for (let i = 0; i < 4; i++) { await say('αναίρεση'); await once((all) => all.length === 3 - i); }
  const back = await until(async () => { const c = (await cards())[0]; return c && Math.abs(c.width - lab.width) < 3 && Math.abs(c.x - lab.x) < 3 ? c : null; });
  check('undo, step by step: the experiment is as it was', back && !(await items()).length, `${JSON.stringify(lab)} → ${JSON.stringify((await cards())[0])}`);
  check('no page errors', !errors.length, errors.join(' | '));
});
