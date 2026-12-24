// Guided practice on the student's own page: a wrong try without the answer, the solution, a section that ends and comes back, Lumina without AI.
const path = require('node:path');
const fs = require('node:fs');
const { check: say, run, onExit, OUT } = require('./lib.cjs');
const { chromium } = require('playwright');
const BASE = process.env.E2E_URL;
const DAY = 86400000;
const check = (name, ok, detail = '') => say(ok, name, detail);

run(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  onExit(() => browser.close());
  const errors = [];
  const subjects = (await (await fetch(`${BASE}/api/tutor/subjects`)).json()).subjects;
  const physics = subjects.find((s) => s.id === 'C-2358'), guided = physics.sections.filter((s) => s.guided && s.questions >= 5);
  const [weak, due] = guided;
  const open = async (width, height, store) => {
    const ctx = await browser.newContext({ viewport: { width, height }, locale: 'el-GR' });
    await ctx.addInitScript((kept) => { localStorage.setItem('lumina.lang', 'el'); for (const [k, v] of Object.entries(kept)) if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify(v)); }, store);
    const p = await ctx.newPage();
    p.setDefaultTimeout(9000);
    p.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
    p.token = '';
    // Σωστό or Λάθος each time, so that the check can find out what is right.
    await p.route('**/api/tutor/question', (r) => r.continue({ postData: JSON.stringify({ ...r.request().postDataJSON(), level: 0 }) }));
    p.on('response', async (r) => { if (/api\/tutor\/question$/.test(r.url()) && r.ok()) p.token = (await r.json()).token; });
    return p;
  };
  const right = async (p) => {
    const n = await p.locator('[data-study] [role="radiogroup"]').count();
    const r = await (await fetch(`${BASE}/api/tutor/answer`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: p.token, answers: { 1: Array(n).fill(1) }, show: true }) })).json();
    return r.marks[0].lines.map(Boolean);
  };
  const choose = async (p, want) => { for (let i = 0; i < want.length; i++) await p.locator('[data-study] [role="radiogroup"]').nth(i).getByRole('radio', { name: want[i] ? 'Σωστό' : 'Λάθος' }).click(); };
  const count = (p) => p.locator('[data-count]').innerText();

  const log = [{ subjectId: 'C-2358', seed: 1, scope: 'full', at: Date.now() - 2 * DAY, got: 3, max: 12, sections: [{ at: weak.ref, got: 3, max: 12 }] }];
  const study = [{ subjectId: 'C-2358', ref: due.ref, at: Date.now() - 3 * DAY, right: true, end: true }];
  const p = await open(1280, 1000, { 'lumina-exam-log': log, 'lumina-study': study });
  await p.goto(`${BASE}/?view=tutor`);
  await p.locator('[data-start]').first().waitFor();
  check('what went well comes back first, then where marks were lost', (await p.locator('[data-ref]').evaluateAll((els) => els.map((e) => e.dataset.why).join())) === 'due,weak');
  await p.screenshot({ path: path.join(OUT, 'today.png'), fullPage: true });

  await p.locator(`[data-ref="${weak.ref}"] [data-start]`).click();
  await p.locator('[data-check]').waitFor();
  check('nothing to check before there is an answer', await p.locator('[data-check]').isDisabled());
  let want = await right(p);
  await choose(p, want.map((x, i) => (i ? x : !x)));
  await p.locator('[data-check]').click();
  await p.locator('[data-hint]').waitFor();
  const hint = await p.locator('[data-hint]').innerText();
  check('a wrong try hears how many are right, not which', hint.includes(`Σωστές είναι ${want.length - 1} από τις ${want.length}`) && !/(?:^|\s)[αβγ]\./.test(hint), hint.replace(/\s+/g, ' '));
  await p.screenshot({ path: path.join(OUT, 'hint.png'), fullPage: true });
  await p.locator('[data-ask]').fill('Τι σημαίνει αυτό;');
  await p.locator('[data-talk-send]').click();
  await p.locator('[data-talk] [role="alert"]').waitFor();
  check('without AI it says so, and keeps the question', (await p.locator('[data-talk] [role="alert"]').innerText()).includes('λειτουργούν και χωρίς αυτή') && (await p.locator('[data-ask]').inputValue()) !== '');
  await choose(p, want);
  await p.locator('[data-check]').click();
  await p.locator('[data-next]').waitFor();
  check('right at the second try is not right at the first', (await count(p)).includes('0 από 1'), await count(p));
  check('the solution is there', (await p.locator('[data-study]').innerText()).length > 200 && (await p.locator('[data-hint]').count()) === 0);
  await p.screenshot({ path: path.join(OUT, 'solution.png'), fullPage: true });

  for (let i = 0; i < 2; i++) {
    const old = p.token;
    await p.locator('[data-next]').click();
    await p.locator('[data-check]').waitFor();
    await p.waitForFunction(() => document.querySelectorAll('[data-study] [role="radio"][aria-checked="true"]').length === 0);
    while (p.token === old) await p.waitForTimeout(50);
    want = await right(p);
    await choose(p, want);
    await p.locator('[data-check]').click();
    await p.locator('[data-next]').waitFor();
  }
  await p.locator('[data-over]').waitFor();
  check('two in a row end the section for today', (await p.locator('[data-over]').innerText()).includes('Αρκεί για σήμερα') && (await count(p)).includes('2 από 3'));
  await p.screenshot({ path: path.join(OUT, 'over.png'), fullPage: true });
  await p.locator('[data-leave]').click();
  await p.locator('[data-later]').waitFor();
  check('it comes back tomorrow, not today', (await p.locator(`[data-ref="${weak.ref}"]`).count()) === 0 && (await p.locator('[data-later] li').count()) === 1);
  await p.reload();
  await p.locator('[data-later]').waitFor();
  check('and is still known after a reload', true);
  await p.locator('[data-clear-study]').click();
  check('the history can be deleted', (await p.locator('[data-later]').count()) === 0 && (await p.evaluate(() => localStorage.getItem('lumina-study'))) === null);

  const m = await open(390, 844, {});
  await m.goto(`${BASE}/?view=tutor`);
  await m.locator('[data-choose] select').first().selectOption('C-2358');
  await m.locator('[data-choose] select').nth(1).selectOption(due.ref);
  await m.screenshot({ path: path.join(OUT, 'phone-choose.png'), fullPage: true });
  await m.getByRole('button', { name: 'Έναρξη' }).or(m.locator('[data-choose] button')).first().click();
  await m.locator('[data-show]').click();
  await m.locator('[data-next]').waitFor();
  check('the solution can be asked for at once, on a phone too', (await count(m)).includes('0 από 1') && (await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth)));
  await m.screenshot({ path: path.join(OUT, 'phone.png'), fullPage: true });
  check('no errors in the browser', !errors.length, errors.join(' | '));
});
