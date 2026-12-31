// Experiments and book pages on the slide are items like the rest: cleaning the board takes them too (and undo
// brings them back with their settings), side by side, to another slide. Then an experiment that measures by
// itself and one with a target, seen by a student. No AI: every command is instant.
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
  const out = process.env.E2E_OUT || path.join(OUT, 'cards');
  fs.mkdirSync(out, { recursive: true });
  const server = await startServer(4182, {});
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
  const pupil = await open(`/?role=student&room=${room.code}&name=${encodeURIComponent('Άννα')}`, false, { width: 390, height: 780 });
  await page.getByRole('button', { name: /^ζωντανό μάθημα$/i }).click({ timeout: 20_000 });
  await until(() => page.evaluate(() => window.__listening()));
  const toasts = page.locator('[aria-label="Φωνητικές εντολές"] > div');
  const say = async (words) => {
    await page.evaluate((t) => window.__final(`Λούμινα, ${t}`), words);
    const card = await until(async () => { const t = (await toasts.last().innerText({ timeout: 400 }).catch(() => '')).replace(/\s+/g, ' '); return t.includes(words) && t.length > words.length + 14 && !/…$/.test(t) ? t : null; });
    await sleep(250);
    return card || '';
  };
  const titles = async () => (await state()).pages.map((p) => p.title);
  const slide = async () => { const r = await state(); return r.pages.find((p) => p.id === r.currentPageId); };

  const cards = async () => { const r = await state(); return r.pinnedWidgets.filter((w) => w.pageId === r.currentPageId); };
  const lab = page.locator('[data-widget-id]').filter({ has: page.locator('[data-lab-bench]') });
  const angle = () => page.locator('[data-lab-bench] [data-setting="Γωνία"]').first().getAttribute('data-value', { timeout: 6000 });

  // ---------- cleaning the board
  await say('άνοιξε το πείραμα με τις βολές');
  check('the experiment is on the slide', await until(async () => (await cards()).length === 1 && (await lab.count()) === 1));
  await until(() => page.locator('[data-lab-bench] [data-setting="Γωνία"]').count());
  await say('βάλε τη γωνία στις 30 μοίρες');
  check('its angle is 30', (await angle()) === '30', await angle());
  // While she waits for a yes: «αναίρεση» takes back the question, not the angle set before it.
  const asking = page.locator('[aria-label="Φωνητικές εντολές"] [role="alertdialog"]');
  await say('καθάρισε τον πίνακα');
  check('cleaning asks first', await until(async () => (await asking.count()) === 1));
  const taken = await say('αναίρεση');
  check('"undo" answers the question', /Ακυρώθηκε/.test(taken) && (await until(async () => (await asking.count()) === 0)), taken);
  check('and nothing else is taken back', (await cards()).length === 1 && (await angle()) === '30', await angle());
  // Another command instead of an answer: the question is gone, and a yes said later cleans nothing.
  await say('καθάρισε τον πίνακα');
  await until(async () => (await asking.count()) === 1);
  await say('βάλε τη γωνία στις 35 μοίρες');
  check('another command drops the question', await until(async () => (await asking.count()) === 0));
  await page.evaluate(() => window.__final('Λούμινα, ναι'));
  await sleep(700);
  check('a yes after it cleans nothing', (await cards()).length === 1 && (await angle()) === '35', await angle());
  await say('βάλε τη γωνία στις 30 μοίρες');
  await say('καθάρισε τον πίνακα');
  await page.locator('[aria-label="Φωνητικές εντολές"]').getByRole('button', { name: /^καθαρισμός$/i }).click({ timeout: 5000 });
  check('"clean the board" takes the experiment away', await until(async () => (await cards()).length === 0 && (await lab.count()) === 0));
  await say('αναίρεση');
  check('undo brings it back', await until(async () => (await cards()).length === 1 && (await lab.count()) === 1));
  check('with the settings it had', (await until(async () => (await angle().catch(() => '')) === '30')), await angle().catch(() => 'no angle'));

  // ---------- two cards, and another slide
  await say('βάλε δίπλα ένα ακόμα ίδιο πείραμα');
  check('a second one', await until(async () => (await cards()).length === 2));
  await say('βάλε τα δίπλα δίπλα');
  const [p, q] = (await cards()).sort((x, y) => x.x - y.x);
  check('side by side, not on each other', p && q && p.x + p.width <= q.x && q.x + q.width <= 1600, JSON.stringify([p, q]));
  await page.screenshot({ path: path.join(out, '01-side-by-side.png') });
  await say('σβήσε το δεύτερο πείραμα');
  await until(async () => (await cards()).length === 1, 3000);
  if ((await cards()).length > 1) await say('αναίρεση');
  const before = (await state()).pages.length;
  await say('πήγαινε το πείραμα σε νέα διαφάνεια');
  const moved = await until(async () => { const r = await state(); return r.pages.length === before + 1 && r.pinnedWidgets.some((w) => w.pageId === r.currentPageId) ? r : null; });
  check('the experiment goes to a new slide', moved);

  // ---------- it measures by itself
  const card = page.locator('[data-lab-bench]').last();
  await until(() => card.locator('[data-setting="Γωνία"]').count());
  const said = await say('μέτρησε το βεληνεκές για γωνίες από 10 έως 80');
  check('says how many measurements it took', /Έγιναν 8 μετρήσεις/.test(said), said);
  check('a row for each, with the graph', (await card.locator('[data-lab-table] tbody tr').count()) === 8 && (await card.locator('[data-lab-table] svg circle').count()) >= 8);
  const axes = await card.locator('[data-lab-table] select').evaluateAll((l) => l.map((s) => s.value));
  check('range against angle', axes.join('|') === 'Βεληνεκές|Γωνία', axes.join('|'));
  check('the angle is back where it was', (await card.locator('[data-setting="Γωνία"]').getAttribute('data-value')) === '30');
  check('the student sees the same table', await until(async () => (await pupil.locator('[data-lab-table] tbody tr').count()) === 8));
  await page.screenshot({ path: path.join(out, '02-series.png') });

  // ---------- a target
  await say('βάλε στόχο βεληνεκές 20 μέτρα');
  const goal = card.locator('[data-lab-goal]');
  check('the target shows, not reached yet', await until(async () => /Βεληνεκές = 20 m/.test(await goal.innerText().catch(() => '')) && (await goal.getAttribute('data-lab-goal')) !== 'met'));
  check('and is in view, although the table was looked at before', await until(async () => { const [g, c] = await Promise.all([goal.boundingBox(), page.locator('[data-widget-id]').last().boundingBox()]); return g && c && g.y > c.y && g.y + g.height < c.y + c.height; }, 3000));
  check('for the student too, without its buttons', await until(async () => (await pupil.locator('[data-lab-goal]').count()) === 1 && (await pupil.locator('[data-lab-goal] button').count()) === 0));
  await say('βάλε το ύψος στο ελάχιστο');
  await say('βάλε την αρχική ταχύτητα 20');
  for (const degrees of [15]) await say(`βάλε τη γωνία στις ${degrees} μοίρες`);
  check('reached with the sliders', await until(async () => (await goal.getAttribute('data-lab-goal')) === 'met'), await goal.innerText());
  check('and the student sees it reached', await until(async () => (await pupil.locator('[data-lab-goal]').getAttribute('data-lab-goal')) === 'met'));
  await page.screenshot({ path: path.join(out, '03-target.png') });
  await say('σταμάτα την πρόκληση');
  check('the target is gone', await until(async () => (await goal.count()) === 0));

  // ---------- an item by its name; what undo brings back lies where it lay
  await say('νέα διαφάνεια');
  const items = async () => { const r = await state(); return r.pages.find((p) => p.id === r.currentPageId).elements; };
  await until(async () => (await items()).length === 0);
  await say('σχεδίασε ένα τρίγωνο με πλευρές 3, 4, 5');
  await until(async () => (await items()).length === 1);
  await say('γράψε Άσκηση 1');
  const order = async () => (await items()).map((e) => e.kind).join(' ');
  check('a drawing and a line over it', await until(async () => (await order()) === 'diagram text'), await order());
  await say('σβήσε το τρίγωνο');
  check('the triangle goes, by its name', await until(async () => (await order()) === 'text'), await order());
  await say('αναίρεση');
  check('undo puts it back under the line', await until(async () => (await order()) === 'diagram text'), await order());
  const was = (await items())[0];
  await say('κάνε το τρίγωνο πιο μικρό και πήγαινέ το αριστερά');
  check('smaller and to the left, in one sentence', await until(async () => { const d = (await items()).find((e) => e.kind === 'diagram'); return d.width < was.width && d.x < was.x; }), JSON.stringify([was.x, was.width]));
  check('no page errors', errors.length === 0, errors.join(' | '));
});
