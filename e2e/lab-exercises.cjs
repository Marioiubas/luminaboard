// Exercises of an experiment beside it: the app's own with their solution, "draw the experiment", an exercise in several
// parts that stays on one slide, and "the experiment" on the slide after it. The AI is a stand-in.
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
  const out = process.env.E2E_OUT || path.join(OUT, 'lab-exercises');
  fs.mkdirSync(out, { recursive: true });
  const server = await startServer(4184, { ANTHROPIC_API_KEY: 'test-key', NODE_OPTIONS: `--import ${path.join(__dirname, 'fake-ai.mjs')}` });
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
  const titles = async () => (await state()).pages.map((p) => p.title);
  const slide = async () => { const r = await state(); return r.pages.find((p) => p.id === r.currentPageId); };

  const cards = async () => { const r = await state(); return r.pinnedWidgets.filter((w) => w.pageId === r.currentPageId); };
  const items = async () => (await slide()).elements;
  const words = (list) => list.filter((e) => e.kind === 'text').map((e) => e.text.replace(/\s+/g, ' ')).join('\n');
  /** What is written, as it stands on the screen: nothing over the experiment, nothing over each other, all on the slide. */
  const clear = async () => {
    const s = await slide(), c = (await cards())[0];
    const tall = (e) => (e.kind === 'text' ? e.text.split('\n').length * e.fontSize * 1.3 : e.height || 0);
    const rows = [...s.elements].sort((a, b) => a.y - b.y);
    return rows.every((e, i) => e.y + tall(e) <= 900 && (!c || e.x < c.x) && (!rows[i + 1] || e.kind !== 'text' || e.y + tall(e) <= rows[i + 1].y + 14));
  };
  const overlaps = () => page.evaluate(() => {
    const card = document.querySelector('[data-widget-id]')?.getBoundingClientRect();
    const boxes = [...document.querySelectorAll('.katex-display')].map((k) => k.getBoundingClientRect());
    const hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 4 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 4;
    return boxes.filter((b, i) => (card && hit(b, card)) || boxes.some((o, j) => j > i && hit(b, o))).length;
  });
  const shot = (name) => page.screenshot({ path: path.join(out, `${name}.png`) });

  // ---------- the experiment's own exercises: at once, and right
  await say('άνοιξε το πείραμα με το κεκλιμένο επίπεδο');
  await until(() => page.locator('[data-lab-bench] [data-setting]').count());
  await say('γράψε μια λυμένη άσκηση για το πείραμα');
  const solved = await until(async () => { const e = await items(); return e.length > 3 ? e : null; });
  check('a solved exercise: its question, its solution and its answer', solved && /Λυμένη άσκηση/.test(words(solved)) && /Λύση/.test(words(solved)) && /Απάντηση: 6,84 N/.test(words(solved)), solved && words(solved));
  await sleep(700);
  await shot('1-solved');
  check('whole beside the experiment, on the same slide', (await clear()) && (await overlaps()) === 0 && (await cards()).length === 1);
  check('with the numbers the experiment stands at', solved && /2 kg/.test(words(solved)) && /20°/.test(words(solved)) && /0,5/.test(words(solved)), solved && words(solved));
  await say('γράψε άλλη μια λυμένη άσκηση');
  const other = await until(async () => { const t = (await state()).pages.flatMap((p) => p.elements).filter((e) => /^(?:Σώμα|Ένα)/.test(e.text || '')).map((e) => e.text); return t.length === 2 ? t : null; });
  check('"another one" is another one', other && other[0] !== other[1], JSON.stringify(other));
  await say('αναίρεση');
  await until(async () => (await state()).pages.flatMap((p) => p.elements).filter((e) => /^(?:Σώμα|Ένα)/.test(e.text || '')).length === 1);
  await say('αναίρεση');
  check('undo takes all of it away', await until(async () => (await items()).length === 0));
  await say('γράψε δύο ασκήσεις για το πείραμα');
  const two = await until(async () => { const e = await items(); return e.length === 3 ? e : null; });
  check('two exercises, numbered, without their answers', two && /1\. /.test(words(two)) && /2\. /.test(words(two)) && !/Απάντηση/.test(words(two)), two && words(two));
  await say('γράψε τις λύσεις');
  const after = await until(async () => { const r = await state(); const all = r.pages.flatMap((p) => p.elements); return /Λύσεις/.test(words(all)) ? all : null; });
  check('then their solutions, both', after && (words(after).match(/Απάντηση: /g) || []).length === 2, after && words(after));
  await sleep(700);
  await shot('2-solutions');
  check('nothing over anything', (await overlaps()) === 0);

  // ---------- "the experiment" is still that one on the slide after it
  await say('νέα διαφάνεια');
  await until(async () => (await cards()).length === 0);
  const n = (await titles()).length;
  await say('άνοιξε το πείραμα με τις βολές');
  await until(async () => (await cards()).length === 1);
  await until(() => page.locator('[data-lab-bench] [data-setting="Γωνία"]').count());

  // ---------- never a second one over the first
  await say('άνοιξε το πείραμα με τις βολές');
  check('the same experiment again: it is open already', await until(async () => (await page.getByText('Το πείραμα είναι ήδη ανοιχτό', { exact: false }).count()) > 0));
  check('and no copy over it', (await cards()).length === 1 && (await titles()).length === n);
  await say('σχεδίασε το πείραμα');
  check('"draw the experiment": a picture of it beside it, no second one', (await until(async () => (await items()).some((e) => e.kind === 'image'))) && (await cards()).length === 1);
  await say('αναίρεση');
  await until(async () => (await items()).length === 0);

  // ---------- an exercise in several parts, planned with its solution first
  await say('γράψε τους τύπους του πειράματος');
  await until(async () => (await items()).length === 1);
  await say('σκέψου και γράψε μια δύσκολη λυμένη άσκηση με δύο σώματα για το πείραμα');
  const parts = await until(async () => { const r = await state(); const page_ = r.pages.find((p) => p.elements.some((e) => /^Άσκηση/.test(e.text || ''))); return page_ && page_.elements.filter((e) => e.kind === 'math').length >= 4 ? page_ : null; }, 12_000);
  const told = parts && parts.elements.find((e) => /^Άσκηση/.test(e.text || '')), rest = parts ? parts.elements.filter((e) => /υπολ|sqrt|Delta|upsilon_[12] t/.test(e.latex || '') && !/aligned/.test(e.latex)) : [];
  check('the exercise and its four formulas are on one slide', rest.length === 4, String(rest.length));
  check('the question first, its solution under it', told && rest.every((e) => e.y > told.y), JSON.stringify([told?.y, ...rest.map((e) => e.y)]));
  await sleep(700);
  await shot('3-parts');
  check('nothing over anything here either', (await overlaps()) === 0);

  // ---------- the slide after it has no experiment of its own
  await say('νέα διαφάνεια');
  await until(async () => (await cards()).length === 0 && (await items()).length === 0);
  await say('γράψε το συμπέρασμα του πειράματος');
  const end = await until(async () => { const e = await items(); return e.length ? e : null; }, 10_000);
  await sleep(500);
  await shot('4-conclusion');
  check('the conclusion on the next slide is still a short one', end && end.length <= 3 && words(end).length < 500, end && words(end));

  await say('νέα διαφάνεια');
  await until(async () => (await items()).length === 0);
  await say('γράψε δύο ασκήσεις για το πείραμα');
  const later = await until(async () => { const e = await items(); return e.length === 3 ? e : null; });
  check('two exercises on the next slide are the experiment’s own too', later && /1\. /.test(words(later)) && /2\. /.test(words(later)), later && words(later));

  // ---------- a wish of its own: made by the AI, said so, and its sums checked
  await say('νέα διαφάνεια');
  await until(async () => (await items()).length === 0);
  await say('άνοιξε το πείραμα με το κεκλιμένο επίπεδο');
  await until(async () => (await cards()).length === 1);
  await until(() => page.locator('[data-lab-bench] [data-setting]').count());
  const card = await say('γράψε μια πιο δύσκολη λυμένη άσκηση με τριβή για το πείραμα');
  const hard = await until(async () => { const e = await items(); return e.length > 3 ? e : null; }, 12_000);
  await sleep(700);
  await shot('5-harder');
  check('a harder one is the harder one, right at the second try', hard && /σύρεται/.test(words(hard)) && hard.some((e) => /= 5\\/.test(e.latex || '')) && !hard.some((e) => /= 6\\/.test(e.latex || '')), hard && JSON.stringify(hard.map((e) => e.text || e.latex)));
  check('it says who wrote it', /ΤΝ/.test(card), card);
  check('a power inside a sentence is a power', hard && /10⁻⁵/.test(words(hard)) && !/\^\{/.test(words(hard)), hard && words(hard));
  check('whole, beside the experiment', (await clear()) && (await overlaps()) === 0 && (await cards()).length === 1);
  // ---------- an experiment that is one of the studio's simulations
  await say('νέα διαφάνεια');
  await until(async () => (await items()).length === 0);
  const fall = await say('άνοιξε το πείραμα για την πτώση με αντίσταση αέρα');
  await until(async () => (await cards()).length === 1);
  check('"fall with air resistance" opens that simulation, not the spring', (await until(() => page.getByText('Συντελεστής αντίστασης c').count())) && !(await page.getByText('Σταθερά ελατηρίου k').count()));
  check('and says its name', /Πτώση με αντίσταση του αέρα/.test(fall), fall);
  await say('σχεδίασε το πείραμα');
  check('its picture beside it', await until(async () => (await items()).some((e) => e.kind === 'image')));
  await shot('6-air');
  await say('αναίρεση');
  await until(async () => (await items()).length === 0);
  await say('γράψε τους τύπους του πειράματος');
  check('its formulas are those of this simulation, with its own letters', await until(async () => (await items()).some((e) => /c υ\^2/.test(e.latex || ''))), JSON.stringify((await items()).map((e) => e.latex)));
  await say('γράψε δίπλα Προσοχή');
  check('"beside" is where, not a word of the text', await until(async () => (await items()).some((e) => e.text === 'Προσοχή')), JSON.stringify((await items()).map((e) => e.text)));
  check('and nothing over anything', (await overlaps()) === 0 && (await cards()).length === 1);
  await shot('7-beside');
  check('no page errors', errors.length === 0, errors.join(' | '));
});
