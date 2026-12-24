// The public coverage table, in Greek on a phone: from the home page, a subject's lines, its thin lines,
// and from a line straight into practice.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.join(process.env.E2E_OUT, 'coverage');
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
  try {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 740 }, locale: 'el' });
    await ctx.addInitScript(() => { try { localStorage.setItem('lumina.lang', 'el'); localStorage.setItem('lumina.walkthrough.seen', '1'); } catch { /* about:blank */ } });
    const p = await ctx.newPage();
    p.setDefaultTimeout(8000);
    p.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
    p.on('console', (m) => m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 200)));
    await p.goto(`${BASE}/?tab=books`);
    await p.locator('[data-coverage-link]').click();
    await p.locator('[data-subject]').first().waitFor();
    check('all 28 subjects of the two decisions, without an account', (await p.locator('[data-subject]').count()) === 28, String(await p.locator('[data-subject]').count()));
    const summary = async (id) => (await p.locator(`[data-subject="${id}"] [data-summary]`).innerText()).trim();
    check('every line of history is covered', /^19 από τις 19 γραμμές έχουν ερωτήσεις/.test(await summary('C-2069')), await summary('C-2069'));
    check('a covered one says how much', /^25 από τις 25 γραμμές έχουν ερωτήσεις/.test(await summary('C-2360')), await summary('C-2360'));
    await p.screenshot({ path: path.join(OUT, '1-phone.png'), fullPage: true });
    const maths = p.locator('[data-subject="C-2355"]');
    await maths.locator('summary').click();
    check('no teacher has read the questions, and it says so', /Κανένας εκπαιδευτικός του μαθήματος δεν έχει διαβάσει/.test(await maths.locator('[data-unchecked]').innerText()));
    check('each line of the decision, in its words', (await maths.locator('[data-row]').count()) === 22 && (await maths.locator('[data-gap]').count()) === 0);
    const language = p.locator('[data-subject="C-2074"]');
    await language.locator('summary').click();
    check('every line of Modern Greek is covered', (await language.locator('[data-row]').count()) === 8 && (await language.locator('[data-gap]').count()) === 0);
    await maths.screenshot({ path: path.join(OUT, '2-maths.png') });
    const all = await p.locator('[data-row]').count();
    const algebra = p.locator('[data-subject="A-2027"]');
    await algebra.locator('summary').click();
    check('the school subjects show their questions too', /^16 από τις 16 γραμμές έχουν ερωτήσεις/.test(await summary('A-2027')) && /με Θέματα 1 έως 4/.test(await algebra.innerText()) && /^11 από τις 11 γραμμές έχουν ερωτήσεις/.test(await summary('A-2029')), await summary('A-2027'));
    await algebra.screenshot({ path: path.join(OUT, '3-school.png') });
    await p.locator('[data-gaps]').check();
    // Nothing is empty in the national exams; what is left are the lines with few questions.
    const left = await language.locator('[data-row]').count(), gaps = await p.locator('[data-gap]').count(), few = await p.locator('[data-row]').count();
    check('only the thin lines', left === 0 && /τουλάχιστον \d+ ερωτήσεις/.test(await language.innerText()) && gaps === 0 && few < all, `${few} of ${all} lines, ${gaps} without questions`);
    await p.locator('[data-gaps]').uncheck();
    check('the page doesn’t scroll sideways', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await maths.locator('[data-row]', { hasText: 'Παρ. 2.6' }).getByRole('link', { name: 'Εξάσκηση' }).click();
    await p.locator('[data-start]').click();
    await p.locator('[data-question]').first().waitFor();
    check('from a line into practice on it', true);
    await p.goto(`${BASE}/?view=coverage&id=C-2073`);
    await p.locator('[data-subject="C-2073"] [data-row]').first().waitFor();
    check('a link opens one subject', (await p.locator('[data-subject][open]').count()) === 1 && /ολόκληρα, με Θέματα Α έως Δ/.test(await p.locator('[data-subject="C-2073"]').innerText()));
    check('no errors in the browser', errors.length === 0, errors.join(' | '));
  } finally {
    await browser.close();
  }
  console.log(failed ? `${failed} failed` : 'all passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.log('FAIL ', e.message.slice(0, 900)); process.exit(1); });
