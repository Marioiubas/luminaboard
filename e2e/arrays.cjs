// A lesson on arrays and lists in Greek on a touch board of 1920 × 1080: what they are, elements coloured and changed, sums by rows, an exercise and its solution.
// The AI is a stand-in (fake-ai.mjs).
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
  const out = process.env.E2E_OUT || path.join(OUT, 'arrays');
  fs.mkdirSync(out, { recursive: true });
  const server = await startServer(4158, { ANTHROPIC_API_KEY: 'test-key', NODE_OPTIONS: `--import ${path.join(__dirname, 'fake-ai.mjs')}` });
  const { room, teacherToken } = await (await fetch(`${server.url}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Μάθημα', subject: 'Πληροφορική', background: 'white', language: 'el' }) })).json();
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
    const context = await browser.newContext({ viewport: size, hasTouch: true, locale: 'el-GR', permissions: ['microphone'] });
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
  const page = await open(`/?role=teacher&room=${room.code}`, true, { width: 1920, height: 1080 });
  await page.getByRole('button', { name: /^ζωντανό μάθημα$/i }).click({ timeout: 20_000 });
  await until(() => page.evaluate(() => window.__listening()));
  const toasts = page.locator('[aria-label="Φωνητικές εντολές"] > div');
  /** A room takes 30 commands a minute, so a longer lesson waits for its turn. */
  const sent = [];
  const say = async (words) => {
    if (sent.length >= 28) await sleep(Math.max(0, sent[sent.length - 28] + 61_000 - Date.now()));
    sent.push(Date.now());
    await page.evaluate((t) => window.__final(`Λούμινα, ${t}`), words);
    const card = await until(async () => { const t = (await toasts.last().innerText({ timeout: 400 }).catch(() => '')).replace(/\s+/g, ' '); return t.includes(words) && t.length > words.length + 14 && !/…$/.test(t) ? t : null; });
    await sleep(250);
    return card || '';
  };
  const slide = async () => { const r = await state(); return r.pages.find((p) => p.id === r.currentPageId); };

  const items = async () => (await slide()).elements;
  const shot = (name) => page.screenshot({ path: path.join(out, `${name}.png`) });

  const box = (e) => (e.kind === 'shape' ? { x: Math.min(e.x1, e.x2), y: Math.min(e.y1, e.y2), w: Math.abs(e.x2 - e.x1), h: Math.abs(e.y2 - e.y1) } : { x: e.x, y: e.y, w: e.width ?? Math.max(...(e.text || '').split('\n').map((l) => l.length)) * (e.fontSize || 20) * 0.45, h: e.height ?? (e.text || '').split('\n').length * (e.fontSize || 20) * 1.25 });
  const over = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 6 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 6;
  const inSight = (e) => { const b = box(e); return b.x >= 0 && b.y >= 0 && b.x + b.w <= 1600 && b.y + b.h <= 900 && !over(b, { x: 0, y: 806, w: 596, h: 94 }); };
  /** Everything on the slide in sight and nothing on top of anything else. */
  const tidy = (all) => all.every(inSight) && all.every((a, i) => all.slice(i + 1).every((b) => !over(box(a), box(b))));
  const told = (all) => JSON.stringify(all.map((e) => [e.text || e.shapeType || e.kind, box(e)]));
  const once = (find) => until(async () => { const all = await items(); return find(all) ? all : null; });

  const programs = (all) => all.filter((e) => e.code);
  const clean = async () => { await say('πήγαινε σε νέα διαφάνεια'); await once((all) => all.length === 0); };
  const drawn = (all, title) => (all || []).find((e) => e.kind === 'diagram' && (e.spec.title || '').startsWith(title));

  await say('τι είναι πίνακας');
  let all = await once((list) => list.length === 1);
  check('«what is an array» is answered at once, with places from 1', /^Πίνακας: [\s\S]*σταθερό/.test(all?.[0].text) && !/από (?:το )?0/.test(all[0].text), told(all || []));
  await say('γράψε από κάτω πώς δηλώνουμε έναν πίνακα ακεραίων με 5 θέσεις');
  all = await once((list) => programs(list).length === 1);
  check('its declaration is written under it, in ΓΛΩΣΣΑ', programs(all || [])[0]?.text === 'ΜΕΤΑΒΛΗΤΕΣ\n   ΑΚΕΡΑΙΕΣ: Α[5]' && programs(all)[0].y > all[0].y && Math.abs(programs(all)[0].x - all[0].x) < 20 && tidy(all), told(all || []));
  await say('σχεδίασε έναν πίνακα με 5 θέσεις και τιμές 3 7 12 9 1');
  await once((list) => drawn(list, 'Πίνακας Α'));
  await say('κύκλωσε το 12');
  await say('χρωμάτισε πράσινη τη θέση 4');
  all = await once((list) => drawn(list, 'Πίνακας Α')?.spec.tint?.length === 2);
  check('one element is circled and another coloured', JSON.stringify(drawn(all, 'Πίνακας Α')?.spec.tint) === JSON.stringify([{ row: 1, col: 2, color: 'red', ring: true }, { row: 1, col: 3, color: 'green' }]), told(await items()));
  await say('αντάλλαξε το 3 με το 7');
  all = await once((list) => drawn(list, 'Πίνακας Α')?.spec.rows[0].join() === '7,3,12,9,1');
  check('two elements change places', Boolean(all), told(await items()));
  await shot('1-array');

  await clean();
  await say('σχεδίασε έναν πίνακα με τις τιμές 5, 3, 8, 1');
  await once((list) => list.length === 1);
  await say('ταξινόμησέ τον με φυσαλίδα');
  all = await once((list) => drawn(list, 'Φυσαλίδα'));
  check('the array on the slide is sorted pass by pass, beside it', all && drawn(all, 'Φυσαλίδα').spec.rows.at(-1).join() === '4,1,3,5,8' && drawn(all, 'Φυσαλίδα').x > drawn(all, 'Πίνακας Α').x + 200 && tidy(all), told(await items()));
  await shot('7-sorted');

  await clean();
  await say('γράψε το άθροισμα κάθε γραμμής ενός πίνακα 3 επί 4');
  all = await once((list) => programs(list).length === 1);
  check('the sums of the rows are an algorithm, not a formula', /^Αλγόριθμος Άθροισμα_γραμμών\n[\s\S]*Σ ← Σ \+ Α\[i, j\]/.test(programs(all || [])[0]?.text), told(all || []));
  await say('κάνε τον πίνακα τιμών δίπλα');
  all = await once((list) => drawn(list, 'Πίνακας τιμών'));
  check('its table of values comes beside it', all && drawn(all, 'Πίνακας τιμών').x > programs(all)[0].x + 300 && tidy(all), told(await items()));
  await shot('2-rows');

  await clean();
  await say('γράψε μια άσκηση με πίνακες για την τάξη');
  all = await once((list) => list.length === 1);
  await sleep(600);
  check('an exercise comes without its solution', /^Άσκηση\n/.test(all?.[0].text) && (await items()).length === 1, told(await items()));
  await say('γράψε τη λύση από κάτω');
  all = await once((list) => programs(list).length === 1);
  check('and its solution when it is asked for, in sight', /^ΠΡΟΓΡΑΜΜΑ [\s\S]*ΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ$/.test(programs(all || [])[0]?.text) && tidy(all), told(all || await items()));
  await shot('3-exercise');

  await clean();
  await say('ποιες είναι οι διαφορές πίνακα και λίστας');
  all = await once((list) => drawn(list, 'Πίνακας και συνδεδεμένη λίστα'));
  check('an array and a list are compared in a table', all && drawn(all, 'Πίνακας και').spec.rows.length >= 4 && tidy(all), told(await items()));
  await shot('4-compared');

  await clean();
  await say('σχεδίασε μια συνδεδεμένη λίστα με 5, 8, 12');
  await once((list) => list.length === 1);
  await say('χρωμάτισε τον κόμβο 8');
  await say('γράψε από κάτω πώς εισάγουμε έναν κόμβο');
  all = await once((list) => list.length === 2);
  check('a node is coloured and the steps are written under the list', all?.[0].spec?.mark?.join() === '8' && /^Εισαγωγή κόμβου/.test(all[1].text) && all[1].y > all[0].y + all[0].height - 4 && tidy(all), told(await items()));
  await shot('5-list');

  await clean();
  await say('σχεδίασε διπλά συνδεδεμένη λίστα με 4, 9, 15');
  all = await once((list) => list[0]?.spec?.double);
  check('a doubly linked list is drawn with arrows both ways and under its own name', all && /^Διπλά/.test(all[0].spec.title) && tidy(all), told(await items()));
  await shot('5b-double');

  await clean();
  await say('σχεδίασε μια ουρά με τα στοιχεία 5, 7, 2');
  await once((list) => list.length === 1);
  await say('βγάλε το πρώτο');
  await say('βάλε το 4');
  all = await once((list) => list[0]?.spec?.rows?.[0]?.join() === '7,2,4');
  check('the first leaves the queue and another comes in at the end', Boolean(all), told(await items()));
  await shot('6-queue');
  check('no page error', errors.length === 0, errors.join(' | '));
});
