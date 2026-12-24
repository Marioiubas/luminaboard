// A teacher's own files: read in the browser, searched by page, opened at the page, used by Lumina and the students' tutor.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');
const { sleep, startServer } = require('./lib.cjs');
const OUT = path.join(process.env.E2E_OUT, 'library');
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
      await ctx.addInitScript(() => { localStorage.setItem('lumina.lang', 'el'); localStorage.setItem('lumina.walkthrough.seen', '1'); });
      if (init) await ctx.addInitScript(init, arg);
      const p = await ctx.newPage();
      p.setDefaultTimeout(8000);
      p.on('pageerror', (e) => errors.push(`${p.url()}: ${e.message}`));
      return p;
    };
    // Three pages: two with Greek text, one that is only a picture.
    const maker = await browser.newPage();
    await maker.setContent(`<style>section{break-after:page;font:18px serif}</style>
      <section><h1>Ορμή</h1><p>Η ορμή ενός σώματος είναι το γινόμενο της μάζας επί την ταχύτητά του. ${'Ασκήσεις για το σπίτι και παρατηρήσεις. '.repeat(20)}</p></section>
      <section><p>Αρχή διατήρησης της ορμής: σε ένα μονωμένο σύστημα η συνολική ορμή μένει σταθερή, και στις πλαστικές κρούσεις.</p></section>
      <section><svg width="300" height="300"><circle cx="150" cy="150" r="100"/></svg></section>`);
    // Given as contents: Chromium cannot open a path with Greek letters on every machine.
    const pdf = { name: 'Σημειώσεις Φυσικής.pdf', mimeType: 'application/pdf', buffer: await maker.pdf() };
    const txt = { name: 'Ιστορία.txt', mimeType: 'text/plain', buffer: Buffer.from('Ο Ιωάννης Καποδίστριας έφτασε στο Ναύπλιο τον Ιανουάριο του 1828.\n\nΔολοφονήθηκε το 1831.') };
    await maker.setContent('<svg width="300" height="300"><circle cx="150" cy="150" r="100"/></svg>');
    const scan = { name: 'Σάρωση.pdf', mimeType: 'application/pdf', buffer: await maker.pdf() };

    const post = async (url, body, headers = {}) => (await fetch(BASE + url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) }));
    const { room, teacherToken } = await (await post('/api/rooms', { title: 'Κρούσεις', subject: 'Φυσική', background: 'white', language: 'el' })).json();
    const t = await open({ viewport: { width: 1360, height: 900 } }, ([c, tok]) => sessionStorage.setItem(`luminaboard:teacher-token:${c}`, tok), [room.code, teacherToken]);
    await t.goto(`${BASE}/?role=teacher&room=${room.code}`);
    await t.waitForSelector('canvas');
    const openFiles = async () => {
      await t.getByRole('button', { name: 'Τάξη', exact: true }).click();
      await t.getByRole('button', { name: 'Τα αρχεία μου' }).click();
      await t.locator('[data-library]').waitFor();
    };
    await openFiles();
    await t.locator('[data-library] input[type=file]').setInputFiles([pdf, txt, scan]);
    await t.locator('[data-file="Ιστορία"]').waitFor();
    await t.locator('[data-file="Σάρωση"]').waitFor();
    check('the pages with no text are said', (await t.locator('[data-file="Σημειώσεις Φυσικής"]').innerText()).includes('3 σελίδες · 1 δεν έχει κείμενο'), await t.locator('[data-file="Σημειώσεις Φυσικής"]').innerText());
    check('a scan is taken, and offered to be read', /Ανάγνωση της σελίδας που είναι εικόνα/.test(await t.locator('[data-file="Σάρωση"]').innerText()), await t.locator('[data-file="Σάρωση"]').innerText());
    const find = async (q) => {
      await t.getByRole('textbox', { name: 'Αναζήτηση στα αρχεία μου' }).fill(q);
      await t.keyboard.press('Enter');
      await until(async () => !(await t.locator('[data-library] [role=status]').innerText()).trim());
      await sleep(150);
      return t.locator('[data-hits]').innerText();
    };
    const hit = await find('διατήρηση ορμής στην κρούση');
    check('a question finds the page', /^Σημειώσεις Φυσικής, σελ\. 2/.test(hit), hit.slice(0, 160));
    await t.screenshot({ path: path.join(OUT, 'search.png') });
    check('another file answers another question', /^Ιστορία, μέρος 1/.test(await find('πότε έφτασε ο Καποδίστριας')));
    check('what is not there is said to be missing', (await find('φωτοσύνθεση χλωροπλάστες')).includes('Τίποτα για «φωτοσύνθεση χλωροπλάστες» στα αρχεία σας'));
    await find('διατήρηση ορμής στην κρούση');
    await t.locator('[data-hit="2"]').getByRole('button', { name: 'Δείτε τη σελίδα' }).click();
    await t.locator('[data-sheet="2"] img').waitFor();
    check('the original page is shown', (await t.locator('[data-sheet]').innerText()).includes('σελίδα 2 από 3'));
    await t.getByRole('button', { name: 'Επόμενη σελίδα' }).click();
    await t.locator('[data-sheet="3"] img').waitFor();
    check('and one can turn the pages', await t.getByRole('button', { name: 'Επόμενη σελίδα' }).isDisabled());
    await t.screenshot({ path: path.join(OUT, 'page.png') });
    await t.getByRole('button', { name: 'Πίσω στα αρχεία' }).click();
    await t.locator('[data-hit="2"]').getByRole('button', { name: 'Η σελίδα στον πίνακα' }).click();
    await t.locator('[data-library]').waitFor({ state: 'detached' });
    check('the page goes on the board', await until(() => t.getByText(/^Σημειώσεις Φυσι.* σελ\. 2$/).count()));
    await t.screenshot({ path: path.join(OUT, 'board.png') });

    // A page that is a picture: read by the app, compared by the teacher.
    await openFiles();
    const scanned = t.locator('[data-file="Σάρωση"]');
    await scanned.getByRole('checkbox').check();
    await scanned.locator('[data-read-scans]').click();
    await scanned.locator('[data-check-scans]').waitFor();
    const asked = async () => (await (await t.request.post(`${BASE}/api/ai/tutor`, { data: { roomCode: room.code, language: 'el', question: 'Πού γίνεται η φωτοσύνθεση στους χλωροπλάστες;' } })).json()).sources;
    check('what was read is found, and said to be unchecked', /διαβάστηκε από σάρωση, δεν έχει ελεγχθεί/.test(await find('φωτοσύνθεση χλωροπλάστες')));
    check('students are not told it before the teacher has looked', !(await asked()));
    await scanned.locator('[data-check-scans]').click();
    await t.locator('[data-scan-text] textarea').waitFor();
    check('page and text are side by side', /χλωροπλάστες/.test(await t.locator('[data-scan-text] textarea').inputValue()) && (await t.locator('[data-sheet] img').count()) === 1);
    await t.screenshot({ path: path.join(OUT, 'scan.png') });
    await t.locator('[data-scan-text] textarea').fill('Στους χλωροπλάστες γίνεται η φωτοσύνθεση: από διοξείδιο του άνθρακα και νερό φτιάχνεται γλυκόζη με την ενέργεια του φωτός.');
    await t.locator('[data-checked]').click();
    await t.locator('[data-library] [data-file="Σάρωση"]').waitFor();
    check('once checked it is like any other page', !(await scanned.locator('[data-check-scans]').count()) && !/δεν έχει ελεγχθεί/.test(await find('φωτοσύνθεση χλωροπλάστες')));
    check('and the students’ tutor may use it', JSON.stringify(await asked()) === JSON.stringify([{ title: 'Σάρωση', page: 1 }]), JSON.stringify(await asked()));
    await t.locator('[data-hit="1"]').getByRole('button', { name: 'Δείτε τη σελίδα' }).click();
    await t.locator('[data-put-text]').click();
    const board = async () => new Promise((ok) => {
      const ws = new WebSocket(`${BASE.replace(/^http/, 'ws')}/ws?room=${room.code}`);
      ws.on('open', () => ws.send(JSON.stringify({ type: 'room:join', roomCode: room.code, role: 'student', clientId: `probe-${Math.random()}`, name: 'Probe' })));
      ws.on('message', (d) => { const m = JSON.parse(String(d)); if (m.type === 'room:state') { ws.close(); ok((m.state ?? m.room).pages); } });
      setTimeout(() => { ws.close(); ok([]); }, 3000);
    });
    const written = await until(async () => (await board()).find((p) => p.elements.some((el) => el.kind === 'text' && /φτιάχνεται γλυκόζη/.test(el.text.replace(/\n/g, ' ')))));
    check('its text goes on the board as text, on a slide of its own when this one is a picture', Boolean(written) && !written.elements.some((el) => el.kind === 'image'), JSON.stringify(written ?? null).slice(0, 200));
    await t.screenshot({ path: path.join(OUT, 'scan-board.png') });

    // Who may look.
    const anon = await fetch(`${BASE}/api/library?room=${room.code}`);
    check('a student with the code sees no files', anon.status === 401, String(anon.status));
    check('and cannot search them', (await post(`/api/library/search?room=${room.code}`, { q: 'ορμή' })).status === 401);

    // The students' tutor: only what the teacher opened to it.
    const s = await open({ viewport: { width: 1200, height: 850 } });
    await s.goto(`${BASE}/?role=student&room=${room.code}&name=${encodeURIComponent('Μαρία')}`);
    await s.waitForSelector('canvas');
    const ask = async (q) => {
      const r = await (await s.request.post(`${BASE}/api/ai/tutor`, { data: { roomCode: room.code, language: 'el', question: q } })).json();
      return r;
    };
    check('the tutor gets nothing the teacher kept', !(await ask('Τι είναι η διατήρηση της ορμής;')).sources);
    await openFiles();
    await t.locator('[data-file="Σημειώσεις Φυσικής"]').getByRole('checkbox').check();
    await sleep(400);
    const with_ = await ask('Τι είναι η διατήρηση της ορμής;');
    check('then it names file and page', JSON.stringify(with_.sources) === JSON.stringify([{ title: 'Σημειώσεις Φυσικής', page: 2 }]), JSON.stringify(with_));
    check('a file that was not opened stays shut', !(await ask('Πότε έφτασε ο Καποδίστριας;')).sources);
    await s.getByRole('button', { name: /^Βοηθός/ }).first().click().catch(() => {});
    const box = s.getByPlaceholder('Ρωτήστε', { exact: false }).last();
    await box.fill('Τι είναι η διατήρηση της ορμής;');
    await s.keyboard.press('Enter');
    check('the student sees where it comes from', await until(async () => (await s.locator('[data-tutor-sources]').innerText().catch(() => '')).includes('Σημειώσεις Φυσικής, σελ. 2')));
    await s.screenshot({ path: path.join(OUT, 'tutor.png') });
    await t.keyboard.press('Escape');

    // Lumina, live.
    await t.getByRole('button', { name: /^ζωντανό μάθημα$/i }).click();
    await until(() => got.some((m) => m.setup));
    const setup = JSON.stringify(got.find((m) => m.setup));
    check('Lumina knows of the files', setup.includes('my_files'));
    gem.send(JSON.stringify({ setupComplete: {} }));
    await sleep(400);
    gem.send(JSON.stringify({ toolCall: { functionCalls: [{ id: 'f1', name: 'look_up', args: { kind: 'my_files', query: 'διατήρηση ορμής' } }] } }));
    const said = await until(() => got.filter((m) => m.toolResponse).flatMap((m) => m.toolResponse.functionResponses).find((x) => x.id === 'f1'));
    check('and reads them with file and page', /«Σημειώσεις Φυσικής», σελ\. 2: .*μονωμένο/.test(JSON.stringify(said?.response)), JSON.stringify(said?.response).slice(0, 200));

    // Deleting.
    await openFiles();
    await t.getByRole('button', { name: 'Διαγραφή: Σημειώσεις Φυσικής' }).click();
    await t.getByRole('button', { name: 'Οριστική διαγραφή' }).click();
    await t.locator('[data-file="Σημειώσεις Φυσικής"]').waitFor({ state: 'detached' });
    check('a deleted file is no longer used', !(await ask('Τι είναι η διατήρηση της ορμής;')).sources);

    const m = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const email = `t${Date.now()}@example.com`;
    await m.goto(BASE);
    const reg = await m.evaluate(async (e) => (await fetch('/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: e, password: 'Kalimera-2026!', name: 'Άννα', role: 'teacher' }) })).status, email);
    const mine = await m.evaluate(async () => { const r = await fetch('/api/library'); return { status: r.status, body: await r.json() }; });
    check('an account has its own files, empty at first', reg < 300 && mine.status === 200 && mine.body.account === true && mine.body.files.length === 0, `${reg} ${JSON.stringify(mine).slice(0, 120)}`);
    check('no errors in the browser', !errors.length, errors.join(' | '));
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
