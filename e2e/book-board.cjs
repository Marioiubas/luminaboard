// A unit of the school book on the board: said out loud, chosen among classes, its page and notes side by
// side, the experiment that goes with it, an experiment described with its settings, and the same through
// the live voice. The books' site is played by this script: the checks never reach the real one.
const { chromium } = require('playwright');
const { WebSocketServer } = require('ws');
const fs = require('node:fs');
const path = require('node:path');
const { OUT, check, run, onExit, startServer, sleep, WebSocket } = require('./lib.cjs');

const FAKE_SPEECH = () => {
  if (window !== window.top) return;
  const recs = [];
  class FakeRec {
    constructor() { this.running = false; this.finals = []; recs.push(this); }
    start() { this.running = true; setTimeout(() => this.onstart && this.onstart(), 10); }
    stop() { this.running = false; setTimeout(() => this.onend && this.onend(), 10); }
    abort() { this.stop(); }
  }
  window.webkitSpeechRecognition = FakeRec;
  window.SpeechRecognition = FakeRec;
  window.__listening = () => recs.some((x) => x.running);
  window.__final = (text) => {
    const r = recs.filter((x) => x.running).slice(-1)[0];
    if (!r) return false;
    r.finals.push(text);
    r.onresult({ resultIndex: r.finals.length - 1, results: r.finals.map((t) => Object.assign([{ transcript: t }], { isFinal: true })) });
    return true;
  };
};

run(async () => {
  const out = path.join(process.env.E2E_OUT || OUT, 'book-board');
  fs.mkdirSync(out, { recursive: true });
  const gem = { conn: null, got: [] };
  const wss = new WebSocketServer({ port: 4476 });
  onExit(() => wss.close());
  wss.on('connection', (ws) => {
    gem.conn = ws;
    ws.on('message', (d) => gem.got.push(JSON.parse(String(d))));
  });
  const until = async (find, ms = 12_000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(60)) {
      const hit = await find();
      if (hit) return hit;
    }
    return null;
  };
  const server = await startServer(4176, { GEMINI_LIVE_URL: 'ws://localhost:4476', GEMINI_LIVE_KEY: 'test-key', ANTHROPIC_API_KEY: 'test-key', NODE_OPTIONS: `--import ${path.join(__dirname, 'fake-ai.mjs')}`, API_RATE_LIMIT_PER_MIN: '2000', AI_RATE_LIMIT_PER_MIN: '300' });
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  onExit(() => browser.close());
  const errors = [], asked = [];

  /** A lesson with its teacher (by the browser's own speech, or the live voice) and a student. */
  const lesson = async (subject, live, slow = false) => {
    const { room, teacherToken } = await (await fetch(`${server.url}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Μάθημα', subject, background: 'white', language: 'el' }) })).json();
    const open = async (url, teacher) => {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'el-GR', permissions: ['microphone'] });
      await context.addInitScript(([c, tok, rt]) => {
        if (window !== window.top) return; // not in the closed frame of the book
        if (tok) sessionStorage.setItem(`luminaboard:teacher-token:${c}`, tok);
        localStorage.setItem('luminaboard:teacher-checklist-dismissed', '1');
        localStorage.setItem('luminaboard:tour-seen:live-walkthrough-v1', '1');
        localStorage.setItem('lumina.lang', 'el');
        localStorage.setItem('lumina.realtimeAuto', rt ? '1' : '0');
      }, [room.code, teacher ? teacherToken : '', live]);
      if (teacher && !live) await context.addInitScript(FAKE_SPEECH);
      await context.route('https://ebooks.edu.gr/**', (route) => {
        asked.push(route.request().url());
        return route.fulfill({ contentType: 'text/html; charset=utf-8', body: `<body style="font:20px serif;margin:30px"><h1>Σελίδα του βιβλίου</h1><p>${new URL(route.request().url()).pathname}</p><script>try{parent.document.title='broken in'}catch(e){document.body.dataset.kept='apart'}</script></body>` });
      });
      // A busy computer: the screen is drawn again only a little after each change (React's own scheduler).
      if (slow) await context.addInitScript(() => { const was = MessagePort.prototype.postMessage; MessagePort.prototype.postMessage = function late(...a) { setTimeout(() => was.apply(this, a), 120); }; });
      const page = await context.newPage();
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(`${server.url}${url}`);
      return page;
    };
    const page = await open(`/?role=teacher&room=${room.code}`, true);
    await page.waitForSelector('[aria-label="Εργαλεία πίνακα"]', { timeout: 15_000 });
    const state = () =>
      new Promise((resolve, reject) => {
        const ws = new WebSocket(`${server.url.replace(/^http/, 'ws')}/ws?room=${room.code}`);
        ws.on('open', () => ws.send(JSON.stringify({ type: 'room:join', roomCode: room.code, role: 'teacher', teacherToken, clientId: `probe-${Math.random().toString(36).slice(2)}`, name: 'Probe' })));
        ws.on('message', (d) => {
          const m = JSON.parse(String(d));
          if (m.type === 'room:state') { ws.close(); resolve(m.room); }
        });
        ws.on('error', reject);
      });
    const write = (pageId, elements) =>
      new Promise((resolve, reject) => {
        const ws = new WebSocket(`${server.url.replace(/^http/, 'ws')}/ws?room=${room.code}`);
        ws.on('open', () => ws.send(JSON.stringify({ type: 'room:join', roomCode: room.code, role: 'teacher', teacherToken, clientId: 'writer', name: 'Writer' })));
        ws.on('message', (d) => {
          if (JSON.parse(String(d)).type !== 'room:state') return;
          for (const element of elements) ws.send(JSON.stringify({ type: 'board:element_add', pageId, element }));
          setTimeout(() => { ws.close(); resolve(); }, 300);
        });
        ws.on('error', reject);
      });
    return { room, page, open, state, write };
  };
  const here = (s) => ({ page: s.pages.find((p) => p.id === s.currentPageId), cards: s.pinnedWidgets.filter((w) => w.pageId === s.currentPageId) });
  const shot = (page, name) => page.screenshot({ path: path.join(out, `${name}.png`) });

  // ------------------------------------------------------------------ spoken, without the live voice
  const { room, page, open, state, write } = await lesson('Μαθηματικά', false);
  await page.getByRole('button', { name: /^ζωντανό μάθημα$/i }).click();
  await until(() => page.evaluate(() => window.__listening()));
  const say = (t) => page.evaluate((x) => window.__final(x), t);
  const card = (re) => until(async () => (await page.locator('[role="status"], [data-voice-toast], [aria-live]').allInnerTexts()).some((t) => re.test(t)) || (await page.getByText(re).count()) > 0, 15_000);

  await say('Λούμινα, φέρε από το βιβλίο τις συναρτήσεις');
  const choice = page.getByTestId('book-choice');
  await choice.waitFor({ timeout: 8000 });
  check((await choice.getByRole('button').count()) === 4, 'functions are taught in three classes: it asks which');
  await sleep(500);
  const free = await choice.getByRole('button').evaluateAll((all) => all.every((b) => { const r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }));
  check(free, 'nothing covers its buttons');
  await shot(page, '1-which-class');
  await say('της Α');
  await until(async () => here(await state()).cards.length);
  let s = await state();
  let now = here(s);
  check(now.cards[0]?.widgetKind.startsWith('book:A-') && s.lesson?.grade === 'A', `«της Α» brings the page of that class and makes it the lesson's unit (${now.cards[0]?.widgetKind}, ${s.lesson?.chapter})`);
  check((await choice.count()) === 0, 'the question goes away');
  const frame = page.locator('[data-testid="book-page"] iframe');
  await frame.waitFor();
  const src = await frame.getAttribute('src');
  const sandbox = await frame.getAttribute('sandbox');
  check(/^https:\/\/ebooks\.edu\.gr\//.test(src) && !/same-origin|top-navigation/.test(sandbox), `the page comes from its official address, in a closed frame (${src})`);
  await until(async () => /Σελίδα του βιβλίου/.test(await page.frameLocator('[data-testid="book-page"] iframe').locator('body').innerText()), 6000);
  check((await page.frameLocator('[data-testid="book-page"] iframe').locator('body').getAttribute('data-kept')) === 'apart' && (await page.title()) !== 'broken in', 'the frame cannot reach the app');

  await until(async () => here(await state()).page.elements.length > 2);
  now = here(await state());
  const right = Math.max(...now.page.elements.map((el) => el.x + (el.kind === 'text' ? Math.max(...el.text.split('\n').map((l) => l.length)) * el.fontSize * 0.5 : 100)));
  check(now.page.elements.length > 2 && right <= now.cards[0].x + 10, `notes are written beside it, not under it (up to ${Math.round(right)}, the page begins at ${now.cards[0].x})`);
  await sleep(500);
  await shot(page, '2-page-and-notes');

  // Turning the page keeps it where it is; the lesson follows.
  const first = now.cards[0];
  await say('Λούμινα, επόμενη ενότητα του βιβλίου');
  await until(async () => here(await state()).cards[0]?.widgetKind !== first.widgetKind);
  s = await state();
  now = here(s);
  check(now.cards.length === 1 && now.cards[0].id === first.id && now.cards[0].widgetKind !== first.widgetKind && now.cards[0].x === first.x, 'the next unit opens in the same card');
  await page.getByRole('button', { name: 'Προηγούμενη ενότητα του βιβλίου' }).click();
  await until(async () => here(await state()).cards[0]?.widgetKind === first.widgetKind);
  check(here(await state()).cards[0].widgetKind === first.widgetKind, 'and the arrow goes back');

  const pupil = await open(`/?room=${room.code}&role=student&name=${encodeURIComponent('Άννα')}`, false);
  const seen = pupil.locator('[data-testid="book-page"]');
  const joined = await until(async () => {
    const go = pupil.getByRole('button', { name: /^(Είσοδος|Συμμετοχή|Μπείτε)/ });
    if (await go.count()) await go.first().click().catch(() => {});
    return seen.count();
  }, 9000);
  check(Boolean(joined) && (await seen.getAttribute('data-book')) === first.widgetKind.slice(5), 'a student sees the same page');
  check((await seen.getByRole('button', { name: /ενότητα του βιβλίου/ }).count()) === 0, 'without the teacher’s arrows');
  await shot(pupil, '3-student');

  // ------------------------------------------------------------------ the experiment that goes with a unit
  await say('Λούμινα, νέα διαφάνεια');
  await until(async () => here(await state()).cards.length === 0);
  await say('Λούμινα, φέρε τη σελίδα του βιβλίου για την οριζόντια βολή');
  await until(async () => here(await state()).cards.length === 1);
  const offer = page.getByRole('region', { name: 'Η Λούμινα προτείνει' });
  await offer.waitFor({ timeout: 6000 }).catch(() => {});
  check((await offer.count()) === 1 && /βολή/i.test(await offer.innerText()), `Lumina suggests the experiment of the unit (${(await offer.count()) ? (await offer.innerText()).replace(/\s+/g, ' ') : 'nothing'})`);
  await sleep(400);
  await shot(page, '4-suggestion');
  const pagesBefore = (await state()).pages.length;
  await say('ναι');
  await until(async () => here(await state()).cards.some((w) => w.widgetKind === 'lab:projectile'));
  s = await state();
  check(here(s).cards.some((w) => w.widgetKind === 'lab:projectile') && s.pages.length === pagesBefore + 1 && here(s).cards.length === 1, 'a plain «ναι» brings it, on a slide of its own so that the page stays in sight');
  await say('Λούμινα, αναίρεση');
  await until(async () => (await state()).pages.length === pagesBefore);
  s = await state();
  check(s.pages.length === pagesBefore && here(s).cards[0]?.widgetKind.startsWith('book:'), 'undo takes the experiment and its slide away');

  await say('Λούμινα, νέα διαφάνεια');
  await until(async () => here(await state()).cards.length === 0);
  await say('Λούμινα, φέρε το κεκλιμένο επίπεδο με γωνία 40 μοίρες και μάζα 3 κιλά');
  const incline = await until(async () => here(await state()).cards.find((w) => w.widgetKind === 'lab:incline'));
  const set = await until(async () => {
    const st = (await state()).artifactSyncStates[incline.artifactId];
    return st && Object.values(st).includes(40) && Object.values(st).includes(3) && st;
  });
  check(Boolean(set), `an experiment described with its settings opens set that way (${JSON.stringify(set || (await state()).artifactSyncStates[incline?.artifactId])})`);
  check(await card(/Άνοιξε το πείραμα|Άνοιξα το πείραμα/), 'and the card says so');
  await sleep(600);
  await shot(page, '5-described');

  // Said loosely while it is open: numbers whose unit only one setting has, and «χωρίς τριβή».
  await say('Λούμινα, κάν’ το 25 μοίρες, 5 κιλά και χωρίς τριβή');
  const loose = await until(async () => {
    const st = (await state()).artifactSyncStates[incline.artifactId];
    return st && st.angle === 25 && Object.values(st).includes(5) && st.mus === 0 && st.muk === 0 && st;
  });
  check(Boolean(loose), `settings are understood without their names (${JSON.stringify(loose || (await state()).artifactSyncStates[incline.artifactId])})`);
  await say('Λούμινα, νέα διαφάνεια');
  await until(async () => here(await state()).cards.length === 0);
  await say('Λούμινα, φέρε το πείραμα της οριζόντιας βολής με ταχύτητα 15 και ύψος 20 μέτρα');
  await until(async () => here(await state()).cards.some((w) => w.widgetKind === 'lab:projectile'));
  check(await card(/Άνοιξε το πείραμα: .*\(.*15 m\/s.*20 m/), 'the card tells every setting, also one that was so already');
  check((await page.getByText(/Δεν ρυθμίστηκε/).count()) === 0, 'and none of them as something that failed');

  // ------------------------------------------------------------------ never over what is written
  const over = (c, e) => e.x < c.x + c.width && c.x < e.x + (e.width || 0) && e.y < c.y + c.height && c.y < e.y + (e.height || 0);
  await say('Λούμινα, νέα διαφάνεια');
  await until(async () => here(await state()).cards.length === 0);
  await say('Λούμινα, ρίξε μια μπάλα από τα 80 μέτρα');
  const fall = await until(async () => here(await state()).cards.find((w) => w.widgetKind === 'lab:freefall'));
  check(Boolean(fall) && (await until(async () => (await state()).artifactSyncStates[fall.artifactId]?.h === 80)), '«ρίξε μια μπάλα από τα 80 μέτρα» brings the free fall from that height');
  await shot(page, '5b-fall');
  await say('Λούμινα, νέα διαφάνεια');
  await until(async () => here(await state()).cards.length === 0);
  const slide = (await state()).currentPageId;
  await write(slide, [0, 1, 2].map((k) => ({ id: `line-${k}`, kind: 'text', text: 'Μια γραμμή σημειώσεων στη μέση του πίνακα', x: 420, y: 300 + k * 60, color: '#0f172a', fontSize: 28, width: 700, height: 40, createdAt: Date.now() })));
  await until(async () => (await page.evaluate(() => 1)) && here(await state()).page.elements.length === 3);
  await sleep(400);
  const slides = (await state()).pages.length;
  await say('Λούμινα, φέρε το εκκρεμές μήκους 2 μέτρα');
  const swing = await until(async () => (await state()).pinnedWidgets.find((w) => w.widgetKind === 'lab:pendulum'));
  s = await state();
  const lines = s.pages.find((p) => p.id === slide).elements;
  check(Boolean(swing) && lines.length === 3 && (swing.pageId !== slide || !lines.some((e) => over(swing, e))), `the experiment is not over the notes (${swing?.pageId === slide ? 'beside them' : 'on a slide of its own'})`);
  check(Boolean(await until(async () => (await state()).artifactSyncStates[swing.artifactId]?.L === 2)), 'and its string is 2 m long, as it was said');
  await shot(page, '5c-swing');
  await say('Λούμινα, αναίρεση');
  check(Boolean(await until(async () => { const q = await state(); return !q.pinnedWidgets.some((w) => w.id === swing.id) && q.pages.length === slides && q.currentPageId === slide; })), 'undo takes away the experiment, and the slide it was given');

  // ------------------------------------------------------------------ from the lesson's chip
  await say('Λούμινα, νέα διαφάνεια');
  await until(async () => here(await state()).cards.length === 0);
  await page.getByTestId('lesson-chip').click();
  await page.getByRole('button', { name: 'Η σελίδα του στον πίνακα' }).click();
  check(Boolean(await until(async () => here(await state()).cards.some((w) => w.widgetKind.startsWith('book:B-')))), 'the lesson’s chapter brings its page with a tap');
  await say('Λούμινα, κλείσε το βιβλίο');
  check(Boolean(await until(async () => here(await state()).cards.length === 0)), '«κλείσε το βιβλίο» puts it away');

  // ------------------------------------------------------------------ the name of the experiment, and a choice inside it
  {
    const { page, state } = await lesson('Χημεία', false); // a room of its own: a room takes 30 commands a minute
    await page.getByRole('button', { name: /^ζωντανό μάθημα$/i }).click();
    await until(() => page.evaluate(() => window.__listening()));
    const say = (x) => page.evaluate((y) => window.__final(y), x);
    const opened = async (what, kind) => {
      await say('Λούμινα, νέα διαφάνεια');
      await until(async () => here(await state()).cards.length === 0);
      await say(`Λούμινα, ${what}`);
      return until(async () => here(await state()).cards.find((w) => w.widgetKind === kind));
    };
    const acid = await opened('φέρε το πείραμα της ογκομέτρησης ισχυρού οξέος', 'lab:titration');
    check(Boolean(acid) && Boolean(await until(async () => (await state()).artifactSyncStates[acid.artifactId]?.acid === 'strong')), '«ογκομέτρηση ισχυρού οξέος» opens it with the strong acid');
    await opened('φέρε το πείραμα της ογκομέτρησης οξέος', 'lab:titration');
    check(Boolean(await until(async () => (await page.getByText(/^Άνοιξε το πείραμα: Ογκομέτρηση$/).count()) > 0)), 'with nothing to set, the card still says it is done');
    const meter = await opened('φέρε ένα πείραμα με εκκρεμές μήκους 2 μέτρα', 'lab:pendulum');
    check(Boolean(meter) && Boolean(await until(async () => (await state()).artifactSyncStates[meter.artifactId]?.L === 2)), '«πείραμα με εκκρεμές μήκους 2 μέτρα» keeps the 2 metres');
    const bar = await page.locator('[role=toolbar][aria-label="Εργαλεία του πειράματος"]').first().evaluate((b) => { const mid = [...b.querySelectorAll('button, select')].map((x) => { const r = x.getBoundingClientRect(); return r.y + r.height / 2; }); return { many: mid.length, apart: Math.round(Math.max(...mid) - Math.min(...mid)) }; });
    check(bar.many > 8 && bar.apart < 12, `the experiment's tools are in one row (${JSON.stringify(bar)})`);
    await shot(page, '5d-named');
    await page.context().close();
  }

  // ------------------------------------------------------------------ «δίπλα»: on the same slide
  {
    const { page, state } = await lesson('Φυσική', false);
    await page.getByRole('button', { name: /^ζωντανό μάθημα$/i }).click();
    await until(() => page.evaluate(() => window.__listening()));
    const say = (x) => page.evaluate((y) => window.__final(y), `Λούμινα, ${x}`);
    const apart = (list) => { const [a, b] = list.sort((p, q) => p.x - q.x); return a.x + a.width <= b.x && a.x >= 0 && b.x + b.width <= 1600; };
    await say('φέρε τη σελίδα του βιβλίου της Β Λυκείου για την ορμή και βάλε δίπλα το πείραμα με τις κρούσεις');
    const two = await until(async () => { const c = here(await state()).cards; return c.length === 2 && apart(c) ? c : null; });
    check(Boolean(two), `the page of the book and the experiment next to it, on one slide (${JSON.stringify((await state()).pinnedWidgets.map((w) => [w.widgetKind, w.pageId, w.x, w.width]))})`);
    await sleep(1200);
    await shot(page, '5e-beside');
    await say('νέα διαφάνεια');
    await until(async () => here(await state()).cards.length === 0);
    await say('άνοιξε το πείραμα με τις βολές');
    await until(async () => here(await state()).cards[0]);
    for (let i = 0; i < 2; i++) { await say('κάνε το πείραμα πιο μεγάλο'); await sleep(900); }
    const wide = here(await state()).cards[0];
    check(wide.width > 1100, `the experiment is large (${wide.width})`);
    await say('γράψε σημειώσεις για τις βολές δίπλα στο πείραμα');
    const noted = await until(async () => { const s = here(await state()); return s.page.elements.length && s.cards.length ? s : null; });
    check(Boolean(noted) && noted.cards[0].width < wide.width && noted.page.elements.every((e) => e.x < noted.cards[0].x), 'notes next to the experiment: it makes room for them');
    await sleep(800);
    await shot(page, '5f-notes-beside');
    await say('αναίρεση');
    check(Boolean(await until(async () => { const s = here(await state()); return !s.page.elements.length && s.cards[0]?.width === wide.width; })), 'undo takes the notes away and gives the experiment its size back');
    // No topic said: the experiment that is open is the topic, and the words themselves are never written.
    await say('γράψε σημειώσεις για το πείραμα');
    const about = await until(async () => { const s = here(await state()); return s.page.elements.length && s.cards.length ? s : null; });
    check(Boolean(about) && about.page.elements.length > 5 && about.cards[0].width < wide.width && !about.page.elements.some((e) => /πείραμα/i.test(e.text || '')), 'notes about the open experiment, beside it');
    await say('αναίρεση');
    await until(async () => { const s = here(await state()); return !s.page.elements.length && s.cards[0]?.width === wide.width; });
    // One line, then a drawing, beside an experiment that fills the slide: it gives way, and only what was asked is written.
    // On a slow computer, where the parts of one change arrive one by one.
    const cpu = await page.context().newCDPSession(page);
    await cpu.send('Emulation.setCPUThrottlingRate', { rate: 6 });
    const beside = (s) => { const k = s.cards[0]; return s.page.elements.every((e) => (e.x ?? 0) + (e.width ?? 0) < k.x) && k.x + k.width <= 1600 && k.width >= 600; };
    await say('σχεδίασε έναν κύκλο ακτίνας 3 με το εμβαδόν του δίπλα στο πείραμα');
    const drawn = await until(async () => { const s = here(await state()); return s.page.elements.length && s.cards[0].x > wide.x ? s : null; });
    check(Boolean(drawn) && drawn.page.elements[0].kind === 'diagram' && beside(drawn), 'a drawing next to the experiment: beside it');
    await say('γράψε Άσκηση 1 δίπλα στο πείραμα');
    const line = await until(async () => { const s = here(await state()); return s.page.elements.length === 2 ? s : null; });
    check(Boolean(line) && line.page.elements.some((e) => e.text === 'Άσκηση 1') && beside(line), '«Άσκηση 1» next to the experiment: those words alone, beside it');
    await sleep(600);
    await shot(page, '5g-line-beside');
    await say('αναίρεση');
    await until(async () => here(await state()).page.elements.length === 1);
    await say('αναίρεση');
    check(Boolean(await until(async () => { const s = here(await state()); return !s.page.elements.length && s.cards[0]?.width === wide.width; })), 'undo gives the experiment its place back, also on a slow computer');
    await cpu.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await sleep(600);
    // About the experiment, with no place said: beside it too. Its formulas are ours, whole; the AI's «…» is not written.
    await say('γράψε τους τύπους του πειράματος');
    const formulas = await until(async () => { const s = here(await state()); return s.page.elements.length && s.cards[0].x > wide.x ? s : null; });
    check(Boolean(formulas) && formulas.page.elements.length === 1 && formulas.page.elements[0].kind === 'math' && /aligned/.test(formulas.page.elements[0].latex) && beside(formulas), 'the formulas of the experiment: all in one place, beside it');
    await say('σκέψου και γράψε μια δύσκολη άσκηση για το πείραμα');
    const exercise = await until(async () => { const s = here(await state()); return s.page.elements.length === 2 ? s : null; });
    await sleep(600);
    await shot(page, '5h-formulas-exercise');
    check(Boolean(exercise) && exercise.page.elements.some((e) => /m v²\/2/.test(e.text || '')) && beside(exercise) && here(await state()).page.elements.length === 2, 'an exercise about the experiment: under them, beside it, and no dots');
    check(new Set(exercise.page.elements.map((e) => Math.round(e.x))).size === 1, 'in line with each other');
    await say('αναίρεση');
    await until(async () => here(await state()).page.elements.length === 1);
    await say('γράψε δύο ερωτήσεις για το πείραμα');
    const questions = await until(async () => { const s = here(await state()); return s.page.elements.length === 3 ? s : null; });
    await sleep(600);
    await shot(page, '5i-two-questions');
    check(Boolean(questions) && beside(questions) && new Set(questions.page.elements.map((e) => Math.round(e.x))).size === 1, 'two questions about it: both on this slide, in the same column');
    await say('σβήσε το πείραμα');
    await until(async () => here(await state()).cards.length === 0);
    await sleep(600);
    await say('σβήσε το πείραμα');
    check(Boolean(await until(async () => (await page.getByText('Δεν υπάρχει πείραμα σε αυτή τη διαφάνεια.', { exact: false }).count()) > 0)), 'no experiment here: said so, and where there is one');
    await page.context().close();
  }

  // ------------------------------------------------------------------ what is measured on the experiment itself
  {
    const { page, state } = await lesson('Φυσική', false);
    await page.getByRole('button', { name: /^ζωντανό μάθημα$/i }).click();
    await until(() => page.evaluate(() => window.__listening()));
    const say = (x) => page.evaluate((y) => window.__final(y), `Λούμινα, ${x}`);
    const items = async () => here(await state()).page.elements;
    const clear = (s) => { const c = s.cards[0]; return Boolean(c) && s.page.elements.every((e) => e.x + (e.width || 0) <= c.x || e.x >= c.x + c.width || e.y >= c.y + c.height); };
    await say('άνοιξε το πείραμα με τις βολές');
    await page.locator('[data-lab-frame] svg[role=img]').first().waitFor();
    await sleep(800);
    await say('ποιο είναι το βεληνεκές');
    check(Boolean(await until(async () => (await page.getByText(/Βεληνεκές: \d/).count()) > 0)), 'a value on its screen is told');
    await say('φτιάξε έναν πίνακα τιμών για το πείραμα');
    const table = await until(async () => ((await page.locator('[data-lab-table] tbody tr').count()) >= 5 ? page.locator('[data-lab-table]') : null), 25_000);
    check(Boolean(table) && (await items()).length === 0, 'a table of values for the experiment: measured on it, no made-up function on the slide');
    await sleep(2500);
    await shot(page, '5j-measured');
    await say('γράψε τις μετρήσεις στον πίνακα');
    const written = await until(async () => { const e = await items(); return e.length === 1 ? e[0] : null; });
    check(written?.kind === 'math' && /array/.test(written.latex) && (written.latex.match(/\\\\/g) || []).length >= 5 && clear(here(await state())), 'the measurements are written beside it, a row for each');
    await sleep(700);
    await shot(page, '5k-measurements-written');
    const apartOnScreen = await page.evaluate(() => {
      const a = document.querySelector('.katex-display').closest('.shadow-surface').getBoundingClientRect(), b = document.querySelector('[data-widget-id]').getBoundingClientRect();
      return Math.round(b.left - a.right);
    });
    check(apartOnScreen >= 0, `as wide on the screen as it was counted: nothing slips under the experiment (${apartOnScreen} px)`);
    await say('αναίρεση');
    await until(async () => (await items()).length === 0);
    await say('βάλε μια εικόνα του πειράματος στον πίνακα');
    const pic = await until(async () => { const e = await items(); return e.length === 2 ? e.find((x) => x.kind === 'image') : null; });
    check(Boolean(pic) && pic.dataUrl.startsWith('data:image/png') && pic.width >= 320 && clear(here(await state())), 'a picture of the experiment with its settings under it, beside it');
    await sleep(700);
    await shot(page, '5l-picture');
    await say('αναίρεση');
    check(Boolean(await until(async () => (await items()).length === 0)), 'one step back takes the picture and its settings away');
    await say('γράψε τους τύπους του πειράματος');
    await until(async () => (await items()).length === 1);
    await say('γράψε ένα λυμένο πρόβλημα για το πείραμα');
    const solved = await until(async () => { const e = await items(); return e.length >= 5 ? e : null; });
    await sleep(700);
    await shot(page, '5m-solved');
    check(Boolean(solved) && Math.max(...solved.map((e) => e.x)) - Math.min(...solved.map((e) => e.x)) < 40 && clear(here(await state())), `an exercise in several parts stands under the formulas, in line with them (${JSON.stringify((solved || []).map((e) => Math.round(e.x)))})`);
    await page.context().close();
  }

  // ------------------------------------------------------------------ two commands at once
  for (const slow of [false, true]) {
    // Both answers come before the new slide does; on a busy computer, before the screen is drawn again.
    const { page, state } = await lesson('Χημεία', false, slow);
    const where = slow ? ' (busy computer)' : '';
    await page.getByRole('button', { name: /^ζωντανό μάθημα$/i }).click();
    await until(() => page.evaluate(() => window.__listening()));
    const first = (await state()).currentPageId;
    await page.evaluate(() => { window.__final('Λούμινα, νέα διαφάνεια'); window.__final('Λούμινα, φέρε το πείραμα της ογκομέτρησης ισχυρού οξέος'); });
    const acid = await until(async () => (await state()).pinnedWidgets.find((w) => w.widgetKind === 'lab:titration'));
    const now = (await state()).currentPageId;
    check(Boolean(acid) && now !== first && acid.pageId === now, `two commands at once: both are done, the experiment on the new slide${where}`);
    check(Boolean(await until(async () => (await page.getByText(/^Άνοιξε το πείραμα: Ογκομέτρηση \(Οξύ: Ισχυρό/).count()) > 0)), `and its card tells the acid that was set${where}`);
    await page.context().close();
  }

  // ------------------------------------------------------------------ the live voice
  const live = await lesson('Φυσική', true);
  await live.page.getByRole('button', { name: /^ζωντανό μάθημα$/i }).click();
  await until(() => gem.got.some((m) => m.setup));
  const send = (m) => gem.conn.send(JSON.stringify(m));
  send({ setupComplete: {} });
  await sleep(700);
  let n = 0;
  const call = async (words, name, args) => {
    const id = `b${++n}`;
    send({ serverContent: { inputTranscription: { text: words } } });
    await sleep(100);
    send({ toolCall: { functionCalls: [{ id, name, args }] } });
    const r = await until(() => gem.got.flatMap((m) => m.toolResponse?.functionResponses || []).find((x) => x.id === id), 20_000);
    send({ serverContent: { turnComplete: true } });
    await sleep(200);
    return r?.response || {};
  };
  let r = await call('φέρε από το βιβλίο τις κρούσεις', 'open_book', { text: 'κρούσεις', part: 'page' });
  check(/Β΄ Λυκείου.*Γ΄ Λυκείου/.test(r.summary || ''), `she hears that two classes teach it, so she can ask (${r.summary})`);
  r = await call('της τρίτης', 'open_book', { text: 'κρούσεις', grade: 'c', part: 'page' });
  check(r.status === 'done' && /call confirm/.test(r.summary) && here(await live.state()).cards[0]?.widgetKind.startsWith('book:C-'), `with the class it is brought, and she may offer the experiment (${r.summary})`);
  r = await call('ναι, φέρ’ το', 'confirm', {});
  const lab = await until(async () => here(await live.state()).cards.find((w) => w.widgetKind.startsWith('lab:')));
  check(r.status === 'done' && Boolean(lab), `«ναι» places it (${r.summary})`);
  r = await call('φέρε το κεκλιμένο με γωνία 25 μοίρες', 'open_lab', { lab: 'incline', details: 'γωνία 25 μοίρες' });
  check(r.status === 'done' && /25/.test(r.summary), `the result tells what was set (${r.summary})`);
  await shot(live.page, '6-live');

  check(asked.every((u) => u.startsWith('https://ebooks.edu.gr/')) && asked.length > 3, `${asked.length} pages asked for, all from the official site`);
  check(errors.length === 0, `no errors on the page (${errors.join(' | ')})`);
});
