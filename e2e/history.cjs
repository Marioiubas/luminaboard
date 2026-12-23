// Ιστορία in the exam studio, in Greek: a whole paper on a phone with its sources, marked at the end,
// a table as a source, and practice on one line from the coverage table.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.join(process.env.E2E_OUT, 'history');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.E2E_URL;
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const open = async (url, viewport = { width: 1280, height: 900 }) => {
    const ctx = await browser.newContext({ viewport, locale: 'el' });
    await ctx.addInitScript(() => { try { localStorage.setItem('lumina.lang', 'el'); localStorage.setItem('lumina.walkthrough.seen', '1'); } catch { /* about:blank */ } });
    const p = await ctx.newPage();
    p.setDefaultTimeout(8000);
    p.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
    p.on('console', (m) => m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 200)));
    await p.goto(`${BASE}${url}`);
    return p;
  };
  const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const start = async (p) => { await p.locator('[data-start]').click(); await p.locator('[data-question]').first().waitFor(); };

  const whole = async () => {
    const p = await open('/?view=exam&id=C-2069&p=full&n=5', { width: 390, height: 844 });
    check('no part is missing', (await p.locator('[data-missing-parts]').count()) === 0);
    await start(p);
    check('four parts, two with a historical source', (await p.locator('[data-question]').count()) === 4 && (await p.locator('[data-reading] figcaption').count()) === 2);
    check('the source says where it is from', /Σύνταγμα του 1864, άρθρα/.test(await p.locator('[data-reading]').first().innerText()));
    check('answers in words can be typed', (await p.locator('[data-question] textarea').count()) === 7, String(await p.locator('[data-question] textarea').count()));
    await p.locator('[data-question] textarea').first().fill('Οι Πεδινοί ήταν πολιτική παράταξη.');
    check('nothing runs off the phone’s screen', !(await wide(p)));
    await p.screenshot({ path: path.join(OUT, 'whole-phone.png'), fullPage: true });
    await p.locator('[data-hand-in]').click();
    await p.locator('[data-confirm-hand-in]').click();
    await p.waitForSelector('[data-result]');
    const all = await p.locator('body').innerText();
    check('criteria tell source from knowledge, and whose the marks are', /από την πηγή: /.test(all) && /από τις γνώσεις: /.test(all) && /όχι επίσημη/.test(all));
    check('seven answers wait for a person', (await p.locator('[data-state="hand"]').count()) === 7, String(await p.locator('[data-state="hand"]').count()));
    await p.screenshot({ path: path.join(OUT, 'marks-phone.png'), fullPage: true });
  };

  const table = async () => {
    const p = await open('/?view=exam&id=C-2069&p=%CE%93&n=1', { width: 390, height: 844 });
    await start(p);
    const t = p.locator('[data-question] table');
    check('figures as a source, with where they are from', (await t.locator('tbody tr').count()) === 3 && /στοιχεία του σχολικού βιβλίου/.test(await p.locator('[data-question]').innerText()));
    check('a wide table scrolls by itself', !(await wide(p)));
    await p.screenshot({ path: path.join(OUT, 'table-phone.png'), fullPage: true });
  };

  const practice = async () => {
    const p = await open('/?view=coverage&id=C-2069');
    const rows = p.locator('[data-subject="C-2069"] [data-row]');
    await rows.first().waitFor();
    check('every line has questions', (await rows.count()) === 19 && (await p.locator('[data-subject="C-2069"] [data-gap]').count()) === 0);
    await p.screenshot({ path: path.join(OUT, 'coverage.png'), fullPage: true });
    await rows.filter({ hasText: 'Παρευξείνιος' }).getByRole('link', { name: 'Εξάσκηση' }).click();
    await start(p);
    check('from the line into practice on it', /Πόντο|Πόντιο|Ποντ|Τραπεζούντα/.test(await p.locator('[data-question]').allInnerTexts().then((x) => x.join(' '))));
    await p.screenshot({ path: path.join(OUT, 'practice.png'), fullPage: true });
  };

  await Promise.all(Object.entries({ whole, table, practice }).map(([name, fn]) => fn().catch((e) => check(name, false, e.message.split('\n').slice(0, 3).join(' ')))));
  check('no errors in the page', errors.length === 0, errors.join(' | '));
  await browser.close();
  process.exit(failed ? 1 : 0);
})();
