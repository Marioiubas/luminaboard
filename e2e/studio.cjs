// Simulations written as data: the studio (Lumina's answer is played by this script), the class that
// follows, and the economics experiments.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.join(process.env.E2E_OUT, 'studio');
fs.mkdirSync(OUT, { recursive: true });
const { WebSocket, sleep, startServer } = require('./lib.cjs');
const BASE = process.env.E2E_URL;
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const OIL = {
  title: 'Μπάλα που πέφτει σε λάδι',
  params: [
    { id: 'm', name: 'Μάζα m', unit: 'g', value: 20, min: 5, max: 50, step: 1 },
    { id: 'b', name: 'Σταθερά αντίστασης b', unit: 'kg/s', value: 0.2, min: 0.05, max: 1, step: 0.05 },
  ],
  consts: [{ id: 'g', name: 'Βαρύτητα', unit: 'm/s^2', value: 9.8 }],
  time: { max: 2 },
  state: [
    { id: 'y', name: 'y', unit: 'm', start: '0', rate: 'v' },
    { id: 'v', name: 'υ', unit: 'm/s', start: '0', rate: 'g - b*v/m' },
  ],
  outputs: [
    { id: 'V', name: 'Ταχύτητα υ', unit: 'm/s', expr: 'v', digits: 3 },
    { id: 'vt', name: 'Οριακή ταχύτητα', unit: 'm/s', expr: 'm*g/b', digits: 2 },
  ],
  views: [
    { kind: 'scene', x: ['-1', '1'], y: ['-2.2', '0.2'], items: [{ kind: 'dot', x: '0', y: '-y', trail: true }, { kind: 'arrow', x: '0', y: '-y', dx: '0', dy: '-m*g', name: 'B', tone: 'green' }, { kind: 'arrow', x: '0', y: '-y', dx: '0', dy: 'b*v', name: 'F', tone: 'rose' }] },
    { kind: 'time', y: { name: 'υ', unit: 'm/s' }, curves: [{ name: 'υ', expr: 'v' }, { name: 'οριακή', expr: 'vt', tone: 'amber', dash: true }] },
  ],
  limits: 'Χωρίς άνωση.',
};

(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const errors = [];
  const open = async (o) => {
    const ctx = await browser.newContext({ locale: 'el-GR', ...o });
    await ctx.addInitScript(() => {
      localStorage.setItem('lumina.lang', 'el');
      localStorage.setItem('luminaboard:teacher-checklist-dismissed', '1');
      localStorage.setItem('luminaboard:tour-seen:live-walkthrough-v1', '1');
    });
    const p = await ctx.newPage();
    p.setDefaultTimeout(12000);
    p.on('pageerror', (e) => errors.push(`${p.url()}: ${e.message}`));
    p.on('console', (m) => m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 200)));
    return p;
  };
  const read = async (q, name) => (await q.locator(`[data-reading="${name}"] dd`).innerText()).replace(/\s/g, ' ');
  const shot = (q, name) => q.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
  const desktop = { viewport: { width: 1280, height: 860 } };

  const studio = async () => {
    const p = await open(desktop);
    let answer = { spec: OIL };
    let asked = null;
    await p.route('**/api/ai/simulation', (r) => {
      asked = JSON.parse(r.request().postData());
      return r.fulfill({ json: answer });
    });
    await p.goto(`${BASE}/?view=lab&id=studio`);
    await p.waitForSelector('[data-lab-frame]');
    check('the studio opens with something to see', /Φθίνουσα/.test(await p.locator('[data-sim-title]').innerText()));
    check('and says which law was checked', /ενέργεια \+ θερμότητα/.test(await p.locator('[data-sim-check=true]').innerText()));
    await p.getByRole('button', { name: 'Έναρξη' }).first().click();
    await p.waitForTimeout(700);
    await p.getByRole('button', { name: 'Παύση' }).first().click();
    check('it runs', !(await read(p, 'Απομάκρυνση x')).startsWith('20'), await read(p, 'Απομάκρυνση x'));
    await shot(p, 'damped');
    await p.locator('[data-studio] textarea').fill('μια μπάλα πέφτει σε λάδι');
    await p.getByRole('button', { name: 'Φτιάξε τη', exact: true }).click();
    await p.waitForFunction(() => /λάδι/.test(document.querySelector('[data-sim-title]')?.textContent || ''));
    check('what Lumina built opens, with its own sliders', asked.request === 'μια μπάλα πέφτει σε λάδι' && (await p.getByLabel('Μάζα m', { exact: true }).inputValue()) === '20');
    check('and its results', /^0,98/.test(await read(p, 'Οριακή ταχύτητα')), await read(p, 'Οριακή ταχύτητα'));
    check('it says who wrote it', await p.getByText('Αυτήν την έγραψε η Lumina').isVisible());
    await p.getByText('Οι τύποι του μοντέλου').click();
    check('its formulas can be read', /g - b\*v\/m/.test(await p.locator('[data-sim-formulas]').innerText()));
    await p.getByLabel('Μάζα m', { exact: true }).fill('40');
    check('a slider changes the result', /^1,96/.test(await read(p, 'Οριακή ταχύτητα')), await read(p, 'Οριακή ταχύτητα'));
    await shot(p, 'oil');
    await p.getByRole('button', { name: 'Αρχικές ρυθμίσεις' }).click();
    check('starting settings keep the simulation', /λάδι/.test(await p.locator('[data-sim-title]').innerText()) && (await p.getByLabel('Μάζα m', { exact: true }).inputValue()) === '20');
    // An answer that does not hold is refused here too, whatever the server said.
    answer = { spec: { ...OIL, outputs: [{ id: 'V', name: 'V', unit: 'kg', expr: 'v' }] } };
    await p.locator('[data-studio] textarea').fill('κάτι λάθος');
    await p.getByRole('button', { name: 'Άλλαξε αυτήν' }).click();
    await p.locator('[data-studio] [role=alert]').waitFor();
    check('a wrong one is not shown', /λάδι/.test(await p.locator('[data-sim-title]').innerText()) && asked.previous?.title === OIL.title);
    await p.context().close();
  };

  // By voice, in a lesson: Lumina's first answer has wrong units, the second is right, the class sees it.
  const lesson = async () => {
    const live = Number(process.env.E2E_LIVE_PORT);
    const file = path.join(OUT, 'oil.json');
    fs.writeFileSync(file, JSON.stringify(OIL));
    const got = [];
    let gem = null;
    const wss = new WebSocket.WebSocketServer({ port: live });
    wss.on('connection', (ws) => { gem = ws; ws.on('message', (d) => got.push(JSON.parse(String(d)))); });
    const until = async (f, ms = 12000) => {
      for (const end = Date.now() + ms; ;) { const v = await f(); if (v || Date.now() > end) return v; await sleep(80); }
    };
    const server = await startServer(live + 300, {
      NODE_OPTIONS: `--import ${path.join(__dirname, 'fake-ai.mjs')}`, FAKE_SIMULATION: file, ANTHROPIC_API_KEY: 'test-key',
      GEMINI_LIVE_URL: `ws://localhost:${live}`, GEMINI_LIVE_KEY: 'test-key',
    });
    try {
      const { room, teacherToken } = await (await fetch(`${server.url}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Πτώση', subject: 'Φυσική', background: 'white', language: 'el' }) })).json();
      const t = await open({ ...desktop, permissions: ['microphone'] });
      await t.addInitScript(([c, tok]) => sessionStorage.setItem(`luminaboard:teacher-token:${c}`, tok), [room.code, teacherToken]);
      await t.goto(`${server.url}/?role=teacher&room=${room.code}`);
      const s = await open(desktop);
      await s.goto(`${server.url}/?role=student&room=${room.code}&name=Maria`);
      await t.getByRole('button', { name: /^ζωντανό μάθημα$/i }).click();
      await until(() => got.some((m) => m.setup));
      gem.send(JSON.stringify({ setupComplete: {} }));
      await sleep(400);
      gem.send(JSON.stringify({ toolCall: { functionCalls: [{ id: 'sim1', name: 'build_simulation', args: { text: 'μια μπάλα πέφτει σε λάδι' } }] } }));
      const said = await until(() => got.filter((m) => m.toolResponse).flatMap((m) => m.toolResponse.functionResponses).find((x) => x.id === 'sim1'));
      check('voice: Lumina says it is done', said?.response.status === 'done' && /λάδι/.test(said.response.summary), JSON.stringify(said?.response).slice(0, 200));
      check('voice: a wrong model was sent back once', /wrong units[\s\S]*mended/.test(server.log));
      const title = (q) => until(async () => (await q.locator('[data-sim-title]').last().innerText().catch(() => '')).includes('λάδι'));
      check('voice: it is on the board', await title(t));
      check('the class sees it too', await title(s));
      check('without the box that builds', (await s.locator('[data-studio]').count()) === 0);
      await t.getByLabel('Μάζα m', { exact: true }).fill('40');
      check('and follows the slider', await until(async () => /^1,96/.test(await read(s, 'Οριακή ταχύτητα'))));
      await shot(t, 'lesson-teacher');
      await shot(s, 'lesson-student');
      await t.context().close();
      await s.context().close();
    } finally {
      wss.close();
      await server.stop();
    }
  };

  const market = async (o, name) => {
    const p = await open(o);
    await p.goto(`${BASE}/?view=lab&id=market`);
    await p.waitForSelector('[data-lab-frame]');
    check(`${name}: the first equilibrium`, /^10 €/.test(await read(p, 'Αρχική τιμή ισορροπίας')), await read(p, 'Αρχική τιμή ισορροπίας'));
    await p.getByLabel('Μεταβολή ζήτησης', { exact: true }).fill('20');
    check(`${name}: demand up by 20% moves it`, /^11,48 €/.test(await read(p, 'Νέα τιμή ισορροπίας')), await read(p, 'Νέα τιμή ισορροπίας'));
    await p.getByLabel('Τιμή στην αγορά', { exact: true }).fill('6');
    check(`${name}: a low price leaves a shortage`, !/^0/.test(await read(p, 'Έλλειμμα')) && /^0/.test(await read(p, 'Πλεόνασμα')), await read(p, 'Έλλειμμα'));
    check(`${name}: fits the screen`, await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    await shot(p, `market-${name}`);
    await p.context().close();
  };
  const all = async () => {
    const p = await open(desktop);
    for (const id of ['ppf', 'demand', 'elasticity', 'production', 'costs', 'gdp', 'labour']) {
      await p.goto(`${BASE}/?view=lab&id=${id}`);
      await p.waitForSelector('[data-lab-frame]');
      const texts = await p.locator('[data-lab-readouts] dd').allInnerTexts();
      check(`${id}: every result is a number`, texts.length > 0 && texts.every((x) => /\d/.test(x) && !/—|NaN/.test(x)), texts.join(' | '));
      if (id === 'elasticity') check('the note keeps its > and <', /\|E_D\| > 1[\s\S]*\|E_D\| < 1/.test(await p.locator('[data-lab-frame]').innerText()));
      await shot(p, id);
    }
    await p.context().close();
  };
  await Promise.all([lesson(), studio(), market(desktop, 'desktop'), market({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, 'phone'), all()]);
  check('no errors in the pages', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
