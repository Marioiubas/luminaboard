// "Write it next to the graph / the circle / the word …": the place is where it goes, never a part of the text. And the ready
// simulations of the studio open by their names. The AI is a stand-in.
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
  const out = process.env.E2E_OUT || path.join(OUT, 'beside-item');
  fs.mkdirSync(out, { recursive: true });
  const server = await startServer(4185, { ANTHROPIC_API_KEY: 'test-key', NODE_OPTIONS: `--import ${path.join(__dirname, 'fake-ai.mjs')}` });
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
  const written = (text) => until(async () => (await items()).find((e) => e.text === text));
  const shot = (name) => page.screenshot({ path: path.join(out, `${name}.png`) });

  await say('κάνε τη γραφική παράσταση της y = x^2');
  const graph = await until(async () => (await items()).find((e) => e.kind === 'diagram'));
  check('a graph to write beside', graph);
  await say('γράψε Κορυφή δίπλα στο γράφημα');
  const top = await written('Κορυφή');
  check('"next to the graph": only the words, at its side', top && (top.x >= graph.x + graph.width || top.x < graph.x) && top.y > graph.y && top.y < graph.y + graph.height, JSON.stringify([top, graph && [graph.x, graph.y, graph.width, graph.height]]));
  await say('γράψε Σχήμα 1 κάτω από το γράφημα');
  const under = await written('Σχήμα 1');
  check('"under the graph": under it', under && under.y >= graph.y + graph.height && under.x > graph.x && under.x < graph.x + graph.width, JSON.stringify(under));
  await say('γράψε τον τύπο της ορμής δίπλα στο γράφημα');
  const formula = await until(async () => (await items()).find((e) => e.kind === 'math'));
  check('a formula goes there too', formula && (formula.x >= graph.x + graph.width || formula.x < graph.x), JSON.stringify(formula));
  await shot('1-graph');

  await say('νέα διαφάνεια');
  await until(async () => (await items()).length === 0);
  await say('κάνε τη γραφική παράσταση της y = x^2 - 4x + 3');
  const curve = await until(async () => (await items()).find((e) => e.kind === 'diagram'));
  await say('γράψε δίπλα στο γράφημα πού τέμνει τον άξονα x');
  const cut = await until(async () => (await items()).find((e) => e.kind === 'text' && /Τέμνει/.test(e.text)));
  check('where it crosses the x axis is worked out and written at its side', cut && /\(1, 0\), \(3, 0\)/.test(cut.text.replace(/\s+/g, ' ')) && (cut.x >= curve.x + curve.width || cut.x < curve.x - 100), JSON.stringify(cut));
  await say('γράψε Η παραβολή τέμνει δύο φορές τον οριζόντιο άξονα και η κορυφή της είναι το χαμηλότερο σημείο της δίπλα στο γράφημα');
  const long = await until(async () => (await items()).find((e) => e.kind === 'text' && /παραβολή/.test(e.text)));
  check('a longer text stands at the side in short lines, on the same slide', long && long.x >= curve.x + curve.width && !/δίπλα/.test(long.text), JSON.stringify(long));
  await shot('1b-facts');

  await say('νέα διαφάνεια');
  await until(async () => (await items()).length === 0);
  await say('κάνε τη γραφική παράσταση της y = x^2 + 1');
  const figure = await until(async () => (await items()).find((e) => e.kind === 'diagram'));
  await say('γράψε δίπλα στο γράφημα τι λέει αυτό το θεώρημα');
  const told = await until(async () => { const all = await items(), m = all.find((e) => e.kind === 'math'), w = all.find((e) => e.kind === 'text'); return m && w ? [m, w] : null; });
  check('a formula and what it says: both at the side of the graph, one under the other', told && told.every((e) => e.x >= figure.x + figure.width) && told[1].y - told[0].y > 40 && told[0].y < figure.y + figure.height / 2 - 60, JSON.stringify([told, figure && [figure.x, figure.width]]));
  await say('γράψε Σχήμα 1 κάτω από το γράφημα');
  await written('Σχήμα 1');
  await say('γράψε Η παραβολή δεν τέμνει ποτέ τον οριζόντιο άξονα κάτω από το γράφημα');
  const lower = await until(async () => (await items()).find((e) => e.kind === 'text' && /ποτέ/.test(e.text)));
  check('under a graph with little room left: on the same slide', lower, JSON.stringify(lower));
  await shot('1c-theorem');

  await say('νέα διαφάνεια');
  await until(async () => (await items()).length === 0);
  await say('σχεδίασε ένα ορθογώνιο τρίγωνο με κάθετες 5 και 12');
  const right = await until(async () => (await items()).find((e) => e.kind === 'diagram'));
  check('a right triangle from its legs is worked out, not left to the AI', right && right.spec.segments.map((s) => s.label).join() === '12,5,13', JSON.stringify(right && right.spec));
  await say('γράψε δίπλα στο σχήμα τι λέει αυτό το θεώρημα');
  const both = await until(async () => { const all = await items(), m = all.find((e) => e.kind === 'math'), w = all.find((e) => e.kind === 'text'); return m && w ? [m, w] : null; });
  check('the explanation stands under its formula, not at the other side of the drawing', both && Math.abs(both[0].x - both[1].x) < 25 && both[1].y > both[0].y, JSON.stringify(both));
  await shot('1d-right-triangle');

  await say('νέα διαφάνεια');
  await until(async () => (await items()).length === 0);
  await say('σχεδίασε έναν κύκλο ακτίνας 3');
  const circle = await until(async () => (await items()).find((e) => e.kind === 'shape' && Math.abs(e.x2 - e.x1) > 100));
  await say('γράψε ακτίνα r δίπλα στον κύκλο');
  const radius = await written('Ακτίνα r');
  check('"next to the circle": beside the circle, not beside its middle', circle && radius && (radius.x >= Math.max(circle.x1, circle.x2) || radius.x < Math.min(circle.x1, circle.x2) - 40), JSON.stringify([radius, circle]));
  await say('γράψε mv δίπλα στη λέξη ακτίνα');
  const small = await written('mv');
  check('"next to the word …": beside that word, and a quantity keeps its small letters', small && radius && Math.abs(small.y - radius.y) < 60, JSON.stringify([small, radius]));
  await say('γράψε ο δρόμος περνάει δίπλα στο ποτάμι');
  check('a sentence that was dictated stays whole', await written('Ο δρόμος περνάει δίπλα στο ποτάμι'));
  await shot('2-circle');

  for (const [name, seen] of [['με τον καφέ', 'Ψύξη ενός καφέ'], ['με τον πυκνωτή', 'Φόρτιση πυκνωτή'], ['με τη γρίπη', 'Διάδοση μιας γρίπης στο σχολείο']]) {
    await say('νέα διαφάνεια');
    await until(async () => (await items()).length === 0);
    const card = await say(`άνοιξε το πείραμα ${name}`);
    check(`«το πείραμα ${name}» opens: ${seen}`, card.includes(seen) && (await until(async () => (await cards()).length === 1)), card);
  }
  await shot('3-simulation');
  check('no page errors', errors.length === 0, errors.join(' | '));
});
