// A planned lesson that keeps time, groups by what each student finds hard, and work for each group.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');
const { sleep, startServer } = require('./lib.cjs');
const OUT = path.join(process.env.E2E_OUT, 'plan-groups');
fs.mkdirSync(OUT, { recursive: true });
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

(async () => {
  const live = Number(process.env.E2E_LIVE_PORT);
  const wss = new WebSocket.WebSocketServer({ port: live });
  const got = [];
  let gem = null;
  wss.on('connection', (ws) => { gem = ws; ws.on('message', (d) => got.push(JSON.parse(String(d)))); });
  const until = async (f, ms = 12000) => {
    for (const end = Date.now() + ms; ;) { const v = await f(); if (v || Date.now() > end) return v; await sleep(80); }
  };
  const server = await startServer(live + 300, {
    NODE_OPTIONS: `--import ${path.join(__dirname, 'fake-ai.mjs')}`, ANTHROPIC_API_KEY: 'test-key',
    GEMINI_LIVE_URL: `ws://localhost:${live}`, GEMINI_LIVE_KEY: 'test-key',
  });
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const errors = [];
  try {
    const BASE = server.url;
    const open = async (o, init, arg) => {
      const ctx = await browser.newContext({ locale: 'el-GR', permissions: ['microphone'], ...o });
      await ctx.addInitScript(() => { try { localStorage.setItem('lumina.lang', 'el'); localStorage.setItem('lumina.walkthrough.seen', '1'); } catch { /* the empty page a new tab starts with */ } });
      if (init) await ctx.addInitScript(init, arg);
      const p = await ctx.newPage();
      p.setDefaultTimeout(8000);
      p.on('pageerror', (e) => errors.push(`${p.url()}: ${e.message}`));
      return p;
    };
    const { room, teacherToken } = await (await fetch(`${BASE}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Κρούσεις', subject: 'Φυσική', background: 'white', language: 'el' }) })).json();
    const t = await open({ viewport: { width: 1360, height: 900 } }, ([c, tok]) => sessionStorage.setItem(`luminaboard:teacher-token:${c}`, tok), [room.code, teacherToken]);
    await t.goto(`${BASE}/?role=teacher&room=${room.code}`);
    await t.waitForSelector('canvas');
    // Everything the students' connections are sent, to be sure of what is not in it.
    const sent = [];
    const student = async (name, size) => {
      const p = await open(size ?? { viewport: { width: 1200, height: 850 } });
      p.on('websocket', (ws) => ws.on('framereceived', (f) => sent.push(String(f.payload))));
      await p.goto(`${BASE}/?role=student&room=${room.code}&name=${encodeURIComponent(name)}`);
      await p.waitForSelector('canvas');
      return p;
    };
    const anna = await student('Άννα', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const vas = await student('Βασίλης');
    const menu = async (item) => {
      await t.getByRole('button', { name: 'Τάξη', exact: true }).click();
      await t.getByRole('button', { name: item, exact: true }).click();
    };

    /* The plan */
    await menu('Σχέδιο μαθήματος');
    const plan = t.locator('[data-plan]');
    await plan.getByRole('button', { name: 'Προτείνετε σχέδιο' }).click();
    await plan.locator('[data-part]').first().waitFor();
    check('the plan adds up to the lesson', (await plan.locator('[data-sum]').innerText()).trim() === '45 από 45 λεπτά', await plan.locator('[data-sum]').innerText());
    check('with our experiment on the topic', await plan.locator('[data-part="lab"]').count() === 1);
    await t.screenshot({ path: path.join(OUT, 'plan.png') });
    await plan.getByRole('spinbutton', { name: 'Λεπτά του μέρους 2' }).fill('17');
    check('a change that does not fit is said', await until(async () => (await plan.locator('[data-sum]').innerText()).includes('3 παραπάνω')), await plan.locator('[data-sum]').innerText());
    await plan.getByRole('button', { name: 'Το μέρος 1 πιο κάτω' }).click();
    check('parts change places', await until(async () => (await plan.locator('[data-part]').first().getAttribute('data-part')) === 'teach'));
    await plan.getByRole('button', { name: 'Έναρξη μαθήματος' }).click();
    const strip = t.locator('[data-plan-strip]');
    await strip.waitFor();
    check('the part now, its time and the bell are on the screen', /Κρούσεις/.test(await strip.innerText()) && /απομένουν 1[0-7]:\d\d/.test(await strip.innerText()) && /Κουδούνι σε 4[45]:\d\d/.test(await strip.innerText()), (await strip.innerText()).replace(/\n/g, ' | '));
    while ((await strip.innerText()).includes('Επόμενο: Πείραμα') === false) { const was = await strip.getAttribute('data-plan-strip'); await strip.getByRole('button', { name: /^Επόμενο/ }).click(); await until(async () => (await strip.getAttribute('data-plan-strip')) !== was); }
    await strip.getByRole('button', { name: /^Επόμενο/ }).click();
    await strip.getByRole('button', { name: 'Ανοίξτε το πείραμα' }).click();
    check('the experiment opens from the strip', await until(() => t.locator('[data-lab], [data-widget]').count().then((n) => n > 0 || t.getByText('Κρούσεις').count().then((k) => k > 2))));
    await t.screenshot({ path: path.join(OUT, 'strip.png') });
    await strip.getByRole('button').first().click();
    const soon = new Date(Date.now() + 9 * 60000);
    await plan.getByRole('textbox', { name: 'Αλλαγή ώρας κουδουνιού' }).fill(`${String(soon.getHours()).padStart(2, '0')}:${String(soon.getMinutes()).padStart(2, '0')}`);
    await plan.getByRole('button', { name: 'Αλλαγή ώρας', exact: true }).click();
    check('an earlier bell: what no longer fits is shown', await until(() => plan.locator('[data-state="out"]').count()), await plan.locator('[data-lesson-left]').innerText());
    await t.screenshot({ path: path.join(OUT, 'late.png') });
    await t.keyboard.press('Escape');

    /* Groups */
    await menu('Ομάδες');
    const box = t.locator('[data-groups]');
    await box.locator('[data-group="1"]').waitFor();
    check('with no evidence the groups are said to be random', (await box.innerText()).includes('οι ομάδες είναι τυχαίες'));
    const section = await box.getByRole('combobox', { name: 'Ενότητα για την ομάδα 1' }).locator('option').nth(1).getAttribute('value');
    await box.getByRole('combobox', { name: 'Ενότητα για την ομάδα 1' }).selectOption(section);
    await box.getByRole('combobox', { name: 'Επίπεδο για την ομάδα 1' }).selectOption('base');
    await box.getByRole('textbox', { name: 'Σημείωμα για την ομάδα 1' }).fill('Συζητήστε πρώτα την ερώτηση 1.');
    await box.getByRole('button', { name: 'Δώστε στην τάξη' }).click();
    await t.locator('[data-groups="given"]').waitFor();
    const card = anna.locator('[data-my-group]');
    await card.waitFor();
    check('the student sees group, partners and note', /Είστε στην ομάδα 1/.test(await card.innerText()) && /Βασίλης/.test(await card.innerText()) && /Συζητήστε πρώτα/.test(await card.innerText()), await card.innerText());
    check('the phone page does not scroll sideways', await anna.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    await anna.screenshot({ path: path.join(OUT, 'card-phone.png') });
    await anna.reload();
    check('and again after a reload', await card.waitFor().then(() => true, () => false));
    const [sheet] = await Promise.all([anna.context().waitForEvent('page'), card.getByRole('link', { name: 'Ανοίξτε τις ασκήσεις' }).click()]);
    sheet.on('pageerror', (e) => errors.push(e.message));
    await sheet.locator('[data-name]').waitFor();
    if (!(await sheet.locator('[data-name]').inputValue())) await sheet.locator('[data-name]').fill('Άννα');
    await sheet.locator('[data-start]').click();
    await sheet.locator('[data-question]').first().waitFor();
    await sheet.locator('[data-hand-in]').click();
    await sheet.locator('[data-confirm-hand-in]').click();
    check('the marks are there at once', await until(async () => /Στα 20\s*0/.test(await sheet.locator('body').innerText())), (await sheet.locator('body').innerText()).slice(0, 200));
    await sheet.screenshot({ path: path.join(OUT, 'marked-phone.png') });
    check('the teacher sees them too', await until(async () => /Άννα\s*0 \/ 20/.test(await box.locator('[data-group="1"]').innerText()), 15000), await box.locator('[data-group="1"]').innerText());
    const eleni = await student('Ελένη');
    await box.locator('[data-outside]').waitFor();
    await box.getByRole('combobox', { name: 'Ομάδα για: Ελένη' }).selectOption('1');
    check('a late student is put in a group', await eleni.locator('[data-my-group="1"]').waitFor().then(() => true, () => false));
    await t.screenshot({ path: path.join(OUT, 'given.png') });

    // The second time there is something to go by.
    await box.getByRole('button', { name: 'Νέες ομάδες' }).click();
    const hard = box.locator('[data-level="struggling"]');
    await hard.waitFor();
    check('what the group’s work showed makes the next groups', /Άννα/.test(await hard.innerText()) && !/Βασίλης/.test(await hard.locator('ul').innerText().then((x) => x.split('Ομάδα')[0])) && /Δυσκολεύονται: /.test(await hard.innerText()), await hard.innerText());
    check('with exercises on it already chosen', (await hard.getByRole('combobox').nth(1).inputValue()) !== '');
    await t.screenshot({ path: path.join(OUT, 'by-difficulty.png') });
    await t.keyboard.press('Escape');
    check('no student was sent the plan or the reasons', sent.length > 5 && !sent.some((x) => /"parts":|"struggling"|"level":"/.test(x)), sent.find((x) => /"parts":|"struggling"|"level":"/.test(x))?.slice(0, 200) ?? '');

    /* Lumina, live */
    await t.getByRole('button', { name: /^ζωντανό μάθημα$/i }).click();
    await until(() => got.some((m) => m.setup));
    gem.send(JSON.stringify({ setupComplete: {} }));
    await sleep(400);
    const call = async (id, name, args) => {
      gem.send(JSON.stringify({ toolCall: { functionCalls: [{ id, name, args }] } }));
      return JSON.stringify((await until(() => got.filter((m) => m.toolResponse).flatMap((m) => m.toolResponse.functionResponses).find((x) => x.id === id)))?.response ?? null);
    };
    const said = await call('q1', 'look_up', { kind: 'lesson_plan' });
    check('Lumina knows where the lesson is', /Lesson plan .*Now: /.test(said) && /left out, no time/.test(said), said.slice(0, 260));
    const was = await strip.getAttribute('data-plan-strip');
    await call('n1', 'lesson_plan', { planAct: 'next' });
    check('and goes on to the next part', await until(async () => (await strip.getAttribute('data-plan-strip')) !== was));
    await call('g1', 'make_groups', { groupCount: 2, by: 'difficulty' });
    await box.locator('[data-group="2"]').waitFor();
    check('groups by difficulty wait for the teacher', (await box.getAttribute('data-groups')) === 'draft' && (await box.locator('[data-group]').count()) === 2);
    await t.screenshot({ path: path.join(OUT, 'lumina.png') });
    check('no errors in the browser', !errors.length, errors.join(' | '));
    void vas;
  } catch (e) {
    console.error(e);
    for (const [i, p] of browser.contexts().flatMap((c) => c.pages()).entries()) await p.screenshot({ path: path.join(OUT, `stuck-${i}.png`) }).catch(() => {});
    failed++;
  } finally {
    await browser.close();
    wss.close();
    await server.stop();
  }
  process.exit(failed ? 1 : 0);
})();
