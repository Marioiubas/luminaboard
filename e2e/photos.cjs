// Work on paper: students photograph it in a class paper, the marker sees it and has it read, and on
// the practice page and in homework it becomes text the student corrects. With a real cloud database.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { check: tell, run, onExit, sleep, startServer, postgres } = require('./lib.cjs');
const OUT = path.join(process.env.E2E_OUT, 'photos');
fs.mkdirSync(OUT, { recursive: true });
const { Client } = require('pg');
const check = (name, ok, detail = '') => tell(ok, name + (detail ? `  — ${detail}` : ''));

run(async () => {
  const pg = await postgres(5549);
  if (!pg) return console.log('SKIPPED: no Postgres installed here');
  // A database of its own: other checks may be using the same Postgres.
  const admin = new Client({ connectionString: pg.url });
  await admin.connect();
  const name = `photos_${process.pid}`;
  await admin.query(`CREATE DATABASE ${name}`);
  onExit(async () => { await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`); await admin.end(); });
  const url = new URL(pg.url);
  url.pathname = `/${name}`;
  const port = Number(process.env.E2E_LIVE_PORT || 3950) + 320;
  const env = { NODE_OPTIONS: `--import ${path.join(__dirname, 'fake-ai.mjs')}`, ANTHROPIC_API_KEY: 'test-key', DATABASE_URL: url.href };
  let server = await startServer(port, env);
  onExit(() => server.stop());
  const BASE = server.url;
  const browser = await chromium.launch();
  onExit(() => browser.close());
  const errors = [];
  const person = async (o = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'el-GR', ...o });
    await ctx.addInitScript(() => { localStorage.setItem('lumina.lang', 'el'); localStorage.setItem('lumina.walkthrough.seen', '1'); });
    const p = await ctx.newPage();
    p.setDefaultTimeout(12000);
    p.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
    return p;
  };
  const shot = (p, name) => p.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
  const maker = await browser.newPage({ viewport: { width: 1500, height: 2100 } });
  await maker.setContent('<body style="background:#f4f1e6;font:italic 64px cursive;padding:120px;line-height:2.2;color:#123"><p>x² − 5x + 6 = 0</p><p>Δ = 25 − 24 = 1</p><p>x = (5 ± 1)/2</p><p>x = 3 ή x = 1</p>');
  const page = { name: 'IMG_1.jpg', mimeType: 'image/jpeg', buffer: await maker.screenshot({ type: 'jpeg', quality: 95 }) };
  const json = async (r) => ({ status: r.status, body: await r.json().catch(() => ({})) });
  const post = (url, body, headers = {}) => fetch(`${BASE}${url}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) }).then(json);

  const room = (await post('/api/rooms', { title: 'Γ2 Μαθηματικά', subject: 'Μαθηματικά' })).body;
  const code = room.room?.code ?? room.code;
  const teacher = { 'x-teacher-token': room.teacherToken };
  const t = await person();
  await t.addInitScript(([c, k]) => sessionStorage.setItem(`luminaboard:teacher-token:${c}`, k), [code, room.teacherToken]);
  await t.goto(`${BASE}/?role=teacher&room=${code}`);
  await t.waitForSelector('canvas');
  await t.keyboard.press('Control+k');
  await t.keyboard.type('Διαγωνίσματα τάξης');
  await t.keyboard.press('Enter');
  const box = t.locator('[data-class-exams]');
  await box.locator('[data-new]').click();
  await box.locator('[data-new-subject]').selectOption('C-2358');
  await box.locator('[data-new-scope]').selectOption('Β');
  await box.locator('[data-create]').click();
  const link = async (id) => (await box.locator(`[data-link="${id}"]`).inputValue()).replace(/^https?:\/\/[^/]+/, BASE);
  const forStudents = await link('students');

  const s = await person({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const calls = [];
  s.on('request', (r) => { if (/\/photos\//.test(r.url())) calls.push({ method: r.method(), url: r.url(), headers: r.headers() }); });
  await s.goto(forStudents);
  await s.locator('[data-name]').fill('Μαρία');
  await s.locator('[data-start]').click();
  const strip = s.locator('[data-photos]').first();
  await strip.waitFor();
  const photographed = await strip.getAttribute('data-photos');
  const add = strip.locator('input[type=file]');
  // The first try is lost on the way: it is sent again and counts once.
  let lost = 0;
  await s.route('**/photos/*', async (route) => {
    if (route.request().method() === 'POST' && !lost++) { await route.fetch(); return route.abort(); }
    return route.fallback();
  });
  await add.setInputFiles(page);
  await strip.locator('[data-sent] img').waitFor({ timeout: 20000 });
  await sleep(300);
  check('a photo whose answer was lost is sent again and counts once', lost > 1 && (await strip.locator('[data-sent]').count()) === 1, `${lost} tries, ${await strip.locator('[data-sent]').count()} photos`);
  await add.setInputFiles([page, page]);
  await strip.locator('[data-sent] img').nth(2).waitFor();
  await strip.getByRole('button', { name: 'Διαγραφή φωτογραφίας 2' }).click();
  await s.waitForFunction(() => document.querySelectorAll('[data-photos] [data-sent]').length === 2);
  check('one can be taken away', true);
  await add.setInputFiles({ name: 'IMG.heic', mimeType: 'image/heic', buffer: Buffer.from('not a picture this browser opens') });
  check('a picture that cannot be opened is said so', /δεν άνοιξε/.test(await strip.getByRole('alert').innerText()));
  check('the phone page doesn’t scroll sideways', await s.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await shot(s, '1-student');
  await s.locator('[data-hand-in]').click();
  await s.locator('[data-confirm-hand-in]').click().catch(() => {});
  await s.locator('[data-photos-until]').waitFor();
  check('after handing in there are some minutes more', /ως τις \d/.test(await s.locator('[data-photos-until]').innerText()));
  await strip.locator('input[type=file]').setInputFiles(page);
  await strip.locator('[data-sent]').nth(2).waitFor();
  await shot(s, '2-handed-in');

  // Nobody else gets at them.
  const get = calls.find((c) => c.method === 'GET');
  check('without the student’s key there is no photo', (await fetch(get.url)).status >= 400);
  check('and with it there is', (await fetch(get.url, { headers: { 'x-sheet-key': get.headers['x-sheet-key'] } })).headers.get('content-type') === 'image/jpeg');

  // A new server with an empty disk: photos come from the cloud, not from a table read whole at start.
  await sleep(2500);
  await server.stop();
  server = await startServer(port, env);
  await t.goto(`${BASE}/?role=teacher&room=${code}`);
  await t.waitForSelector('canvas');
  await t.keyboard.press('Control+k');
  await t.keyboard.type('Διαγωνίσματα τάξης');
  await t.keyboard.press('Enter');
  const m = t;
  await box.locator('[data-paper]').first().click();
  await box.locator('[data-mark-sheets]').click();
  await m.locator('[data-photo-count]').waitFor();
  check('the marker sees who sent photos', (await m.locator('[data-photo-count]').first().innerText()) === '3 φωτογραφίες');
  await m.locator('[data-desk] [data-sheet]').first().click();
  const one = m.locator('[data-photo-of]').first();
  await one.locator('img').waitFor();
  check('a server that has just started shows them', (await one.locator('img').evaluate((i) => i.naturalWidth)) > 800);
  check('one that came after the end says so', /1 λεπτό μετά την παράδοση/.test(await m.locator('[data-photo-of]').nth(2).innerText()));
  await one.getByRole('button', { name: 'Στροφή' }).click();
  await shot(m, '3-turned');
  await one.getByRole('button', { name: 'Στροφή' }).click();
  await one.getByRole('button', { name: 'Στροφή' }).click();
  await one.getByRole('button', { name: 'Στροφή' }).click();
  await one.locator('[data-read]').click();
  await one.locator('textarea').waitFor();
  check('nothing is judged until somebody asks', (await one.locator('[data-status]').count()) === 0);
  await one.locator('[data-check-lines]').click();
  check('and then only the lines that were selected', /Επιλέξτε πρώτα/.test(await one.locator('[data-checked-steps]').innerText()));
  await one.locator('textarea').selectText();
  await one.locator('[data-check-lines]').click();
  await one.locator('[data-checked-steps] [data-status=wrong]').waitFor();
  check('the reading comes with the first wrong step', /Πρώτο λάθος: γραμμή 4/.test(await one.locator('[data-checked-steps]').innerText()), (await one.locator('[data-checked-steps]').innerText()).slice(0, 80));
  check('and with the line it is not sure about', /x=3 ή x=1/.test(await one.locator('[data-unsure]').innerText()));
  await shot(m, '4-marker');
  await one.locator('textarea').fill('x^2-5x+6=0\nΔ=25-24=1\nx=(5±1)/2\nx=3 ή x=2');
  await one.locator('textarea').selectText();
  await one.locator('[data-check-lines]').click();
  await one.locator('[data-status=ok]').first().waitFor();
  check('corrected, the steps are checked again', !(await one.locator('[data-status=wrong]').count()) && !(await one.locator('[data-unsure]').count()));
  check('it gives no marks', (await m.locator(`[data-give="${photographed}"]`).inputValue()) === '');

  // Practice: the photo becomes text, and is not kept.
  const e = await person();
  await e.goto(`${BASE}/?view=exam&id=C-2358`);
  await e.locator('[data-scope]').selectOption('Β');
  await e.locator('[data-seed]').fill('11');
  await e.locator('[data-start]').click();
  const from = e.locator('[data-from-photo]').first();
  await from.waitFor();
  const id = await from.getAttribute('data-from-photo');
  await from.locator('input[type=file]').setInputFiles(page);
  const text = e.locator(`textarea[data-answer="${id}"]`);
  await text.waitFor();
  check('on the practice page it becomes text to correct', (await text.inputValue()).split('\n').length === 4 && /Συγκρίνετε κάθε γραμμή/.test(await from.innerText()));
  await shot(e, '5-practice');

  await e.locator('[data-hand-in]').first().click();
  await e.locator('[data-confirm-hand-in]').click();
  await e.locator(`[data-own="${id}"] textarea`).waitFor();
  check('after handing in it is beside the criteria', /x=3 ή x=1/.test(await e.locator(`[data-own="${id}"] textarea`).inputValue()) && (await e.locator(`[data-give="${id}"]`).count()) === 1);
  await shot(e, '5b-practice-marked');

  // Homework.
  const recap = (await post(`/api/rooms/${code}/recap`, {}, teacher)).body;
  const share = (await post(`/api/recaps/${recap.recap.id}/share`, { enabled: true }, teacher)).body.shareToken;
  const g = await person();
  await g.goto(`${BASE}/?view=homework&id=${recap.homework.id}&s=${encodeURIComponent(share)}`);
  const open = g.locator('[data-from-photo]').first();
  await open.locator('input[type=file]').setInputFiles(page);
  await g.waitForFunction(() => [...document.querySelectorAll('textarea')].some((x) => /x=3 ή x=1/.test(x.value)));
  check('in homework the photo fills the answer', true);
  await shot(g, '6-homework');
  check('the page itself went to the reader', /fake AI: work with its photo/.test(server.log) && !/WITHOUT A PHOTO/.test(server.log));

  // With the paper its photos go.
  const db = new Client({ connectionString: url.href });
  await db.connect();
  onExit(() => db.end());
  const count = async () => Number((await db.query('SELECT count(*) AS n FROM lumina.photos')).rows[0].n);
  const kept = await count();
  const paperId = new URL(forStudents).searchParams.get('id');
  const gone = await fetch(`${BASE}/api/exams/${paperId}`, { method: 'DELETE', headers: teacher });
  check('deleting the paper deletes its photos', kept === 3 && gone.ok && (await count()) === 0, `${kept} before, ${gone.status}, ${await count()} after`);
  check('no errors in the browser', !errors.length, errors.join(' | '));
});
