// A trial in a school: the owner writes the goals, the school agrees on a phone, a teacher reports a lesson from its classroom.
const path = require('node:path');
const fs = require('node:fs');
const { check, run, onExit, startServer, tmp, OUT } = require('./lib.cjs');
const { chromium } = require('playwright');

run(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const port = 4970, data = tmp('pilot'), env = { DATA_DIR: data, SESSION_SECRET: 'pilot-check', API_RATE_LIMIT_PER_MIN: '2000' };
  onExit(() => fs.rmSync(data, { recursive: true, force: true }));
  let server = await startServer(port, env);
  const BASE = server.url;
  const browser = await chromium.launch();
  onExit(() => browser.close());
  const errors = [];
  const page = async (width, height = 800) => {
    const ctx = await browser.newContext({ viewport: { width, height }, locale: 'el' });
    await ctx.addInitScript(() => { try { localStorage.setItem('lumina.lang', 'el'); localStorage.setItem('lumina.walkthrough.seen', '1'); } catch { /* about:blank */ } });
    const p = await ctx.newPage();
    p.setDefaultTimeout(9000);
    p.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
    return p;
  };
  const narrow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

  const o = await page(1100);
  await o.goto(`${BASE}/?view=coverage`);
  await o.locator('[data-pilot-link]').click();
  await o.locator('[data-stop="401"]').waitFor();
  await o.evaluate(async () => { await fetch('/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'owner@example.com', password: 'Kalimera-2026!', name: 'Κάτοχος', role: 'teacher' }) }); });
  await o.reload();
  const setup = await o.locator('[data-setup] code').innerText();
  check((await o.locator('[data-add]').count()) === 0, 'nobody but the owner sees the trial');
  await server.stop();
  server = await startServer(port, { ...env, OWNER_ACCOUNT: setup.split('=')[1] });
  await o.reload();
  await o.locator('[data-school]').fill('Φροντιστήριο Ορίζων');
  await o.locator('[data-target="lessons"]').fill('1');
  await o.locator('[data-target="lost"]').fill('2,5');
  await o.locator('[data-add]').click();
  const link = (await o.locator('[data-link]').innerText()).trim();
  check(link.startsWith(`${BASE}/?view=pilot&s=`), 'the owner writes the goals and gets a link');
  await o.screenshot({ path: path.join(OUT, '1-owner.png'), fullPage: true });

  const t = await page(375, 740);
  await t.goto(link);
  await t.locator('[data-pilot="new"]').waitFor();
  check(/το πολύ 2,5/.test(await t.locator('[data-goal="lost"]').innerText()), 'the school reads the same goals');
  check(await narrow(t), 'on a phone');
  check(/Ορίζων/.test(await t.locator('[data-sheet]').innerText()), 'the sheet for the parents has the school’s name');
  await t.screenshot({ path: path.join(OUT, '2-school.png'), fullPage: true });
  await t.emulateMedia({ media: 'print' });
  check(!(await t.locator('[data-goal="lost"]').isVisible()) && (await t.locator('[data-sheet]').isVisible()), 'only the sheet is printed');
  await t.pdf({ path: path.join(OUT, 'sheet.pdf'), format: 'A4', margin: { top: '14mm', bottom: '14mm', left: '16mm', right: '16mm' } });
  const pages = (fs.readFileSync(path.join(OUT, 'sheet.pdf'), 'latin1').match(/\/Type\s*\/Page\b/g) || []).length;
  check(pages === 1, `on one page (${pages})`);
  await t.emulateMedia({ media: 'screen' });
  await t.locator('[data-who]').fill('Μ. Παπαδάκη');
  await t.locator('[data-role]').fill('Υπεύθυνη σπουδών');
  check(await t.locator('[data-agree]').isDisabled(), 'not before the parents know');
  await t.locator('[data-informed]').check();
  await t.locator('[data-agree]').click();
  await t.locator('[data-pilot="agreed"]').waitFor();
  check((await t.locator('[data-met="null"]').count()) === 6, 'nothing is counted yet, and the page says so');

  // The teacher's own computer: a classroom knows nothing of the trial until the link has been opened here.
  const c = await page(1440, 900);
  const { room, teacherToken } = await (await fetch(`${BASE}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Φυσική Γ΄', subject: 'Φυσική', background: 'white', language: 'el' }) })).json();
  const enter = async () => {
    await c.goto(BASE);
    await c.evaluate(([code, tok]) => sessionStorage.setItem(`luminaboard:teacher-token:${code}`, tok), [room.code, teacherToken]);
    await c.goto(`${BASE}/?role=teacher&room=${room.code}`);
    await c.waitForSelector('canvas');
    await c.keyboard.press('Escape');
    await c.getByRole('button', { name: 'Τάξη', exact: true }).click();
    await c.getByRole('button', { name: 'Σχέδιο μαθήματος', exact: true }).waitFor();
  };
  await enter();
  check((await c.locator('[data-report-lesson]').count()) === 0, 'other classrooms have nothing to do with it');
  await c.goto(link);
  await c.locator('[data-pilot="agreed"]').waitFor();
  await enter();
  await c.locator('[data-report-lesson]').click();
  await c.locator('[data-numbers]').waitFor();
  check(await c.locator('[data-send]').isDisabled(), 'three questions to answer');
  await c.locator('[data-stopped="no"]').click();
  await c.locator('[data-lost]').fill('2');
  await c.locator('[data-again="changes"]').click();
  await c.locator('[data-note]').fill('Άργησε να ανοίξει στα κινητά.');
  await c.screenshot({ path: path.join(OUT, '3-report.png') });
  await c.locator('[data-send]').click();
  await c.locator('[data-reported]').waitFor();
  check(true, 'the lesson is reported from its classroom');

  for (const [k, v] of Object.entries({ 'with.n': '14', 'with.before': '48,5', 'with.after': '66', 'without.n': '12', 'without.before': '50', 'without.after': '60' })) await t.locator(`[data-compare="${k}"]`).fill(v);
  await t.locator('[data-same]').check();
  await t.locator('[data-save-compare]').click();
  check((await t.locator('[data-compared]').getAttribute('data-compared')) === '7.5' && /7,5 μονάδες περισσότερο/.test(await t.locator('[data-compared]').innerText()), 'the comparison counts how much more one class went up');
  await t.reload();
  await t.locator('[data-report]').waitFor();
  check((await t.locator('[data-measure="lessons"]').getAttribute('data-met')) === 'true' && (await t.locator('[data-measure="clean"]').getAttribute('data-met')) === 'null', 'one lesson of one is reached; the rest wait for more lessons');
  check(await narrow(t), 'still fits a phone');
  await t.screenshot({ path: path.join(OUT, '4-results.png'), fullPage: true });

  await o.reload();
  await o.locator('[data-site] summary').click();
  check(/Άργησε να ανοίξει/.test(await o.locator('[data-report]').innerText()), 'the owner reads what went wrong');
  await o.screenshot({ path: path.join(OUT, '5-owner.png'), fullPage: true });
  await o.locator('[data-toggle]').click();
  await o.locator('[data-site]').getByText('Τελείωσε', { exact: true }).waitFor();
  await t.reload();
  await t.getByText('έχει τελειώσει').first().waitFor();
  check((await t.evaluate(() => localStorage.getItem('lumina.pilot'))) === null, 'when the trial ends, classrooms stop asking');
  check(!errors.length, `no page error ${errors.join(' | ')}`);
});
