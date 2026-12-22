// The maths studio: every kind of question answered on the screen, the steps opened one at a time,
// results hidden, and what it says when it cannot tell.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.join(process.env.E2E_OUT, 'maths-studio');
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
  const open = async (size, lang = 'el') => {
    const ctx = await browser.newContext({ ...size, locale: lang });
    await ctx.addInitScript((l) => localStorage.setItem('lumina_lang', l), lang);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
    p.on('console', (m) => m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 200)));
    await p.goto(`${BASE}/?view=lab&id=maths-studio`);
    await p.waitForSelector('[data-solver-steps]');
    return p;
  };
  const tex = (p, sel) => p.locator(`${sel} annotation`).allTextContents();
  const pick = (p, name) => p.getByRole('radio', { name, exact: true }).click();
  const field = (p, name) => p.getByLabel(name, { exact: true });

  const desktop = async () => {
    const p = await open({ viewport: { width: 1280, height: 1000 } });
    check('a full study opens with its table', (await p.locator('[data-solver-table]').count()) === 1 && (await p.locator('[data-solver-block]').count()) >= 5);
    check('every part of it is sure', (await p.locator('[data-solver-block][data-ok=false]').count()) === 0);
    check('the minimum of x ln x is exact', (await tex(p, '[data-solver-steps]')).some((s) => /-?\\frac\{1\}\{e\}|e\^\{-1\}/.test(s)));
    await p.screenshot({ path: path.join(OUT, 'study.png'), fullPage: true });

    await field(p, 'f(x) =').fill('ημx + συνx');
    await p.waitForFunction(() => /ημ/.test(document.querySelector('[data-solver-f]')?.textContent || ''));
    check('Greek names are read and shown', !/\bsin\b/.test(await p.locator('[data-solver-f] .katex-html').innerText()));
    await p.screenshot({ path: path.join(OUT, 'trig.png'), fullPage: true });

    await pick(p, 'Εξίσωση, ανίσωση');
    await field(p, 'Εξίσωση ή ανίσωση').fill('x^2-5x+6 > 0');
    await p.waitForFunction(() => /∪/.test(document.querySelector('[data-reading]')?.textContent || ''));
    check('an inequality has its intervals', /2/.test(await p.locator('[data-reading]').innerText()), (await tex(p, '[data-reading]'))[0]);
    await p.screenshot({ path: path.join(OUT, 'signs.png'), fullPage: true });

    await pick(p, 'Εφαπτομένη');
    await field(p, 'f(x) =').fill('x^3');
    await field(p, 'x₀ =').fill('1');
    await p.waitForFunction(() => /3x/.test((document.querySelector('[data-reading] .katex-html')?.textContent || '').replace(/\s/g, '')));
    check('a tangent line', true, (await tex(p, '[data-reading]'))[0]);
    await p.screenshot({ path: path.join(OUT, 'tangent.png'), fullPage: true });

    await pick(p, 'Εμβαδόν');
    await field(p, 'f(x) =').fill('x+2');
    await field(p, 'g(x) = (κενό: ο άξονας x)').fill('x^2');
    await p.waitForFunction(() => /\\frac\{9\}\{2\}/.test(document.querySelector('[data-reading]')?.innerHTML || ''));
    check('an area, exactly', true, (await tex(p, '[data-reading]'))[0]);
    await p.screenshot({ path: path.join(OUT, 'area.png'), fullPage: true });

    await p.getByLabel('Ένα βήμα τη φορά').check();
    const steps = () => p.locator('[data-solver-block]').count();
    check('one step at a time keeps the answer back', (await steps()) === 1 && (await p.locator('[data-reading]').count()) === 0);
    while (await p.getByRole('button', { name: 'Επόμενο βήμα' }).count()) await p.getByRole('button', { name: 'Επόμενο βήμα' }).click();
    check('and the last step shows it', (await p.locator('[data-reading]').count()) === 1);
    await p.getByRole('button', { name: 'Απόκρυψη αποτελεσμάτων' }).click();
    check('hidden results are nowhere on the page', !/\\frac\{9\}\{2\}/.test(await p.locator('[data-lab-frame]').innerHTML()));
    await p.screenshot({ path: path.join(OUT, 'hidden.png'), fullPage: true });
    await p.getByRole('button', { name: 'Εμφάνιση αποτελεσμάτων' }).first().click();
    await p.getByLabel('Ένα βήμα τη φορά').uncheck();

    await pick(p, 'Όριο');
    await field(p, 'f(x) =').fill('(e^x-1)/x');
    await p.getByLabel(/^Το x τείνει στο/).fill('0');
    await p.waitForFunction(() => document.querySelector('[data-reading] .katex-html')?.textContent?.trim().endsWith('1'));
    check('a limit', true, (await tex(p, '[data-reading]'))[0]);

    await pick(p, 'Πλήρης μελέτη');
    await field(p, 'f(x) =').fill('a x + 1');
    await p.locator('[data-solver-trouble]').waitFor();
    check('a letter it does not know is said, not guessed', (await p.locator('[data-reading]').count()) === 0, await p.locator('[data-solver-trouble]').innerText());
    await field(p, 'f(x) =').fill('');
    await p.getByText('Γράψτε έναν τύπο').waitFor();
    check('an empty formula asks for one', true);
    await p.context().close();
  };

  const phone = async () => {
    const p = await open({ viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true });
    await field(p, 'f(x) =').fill('(x^2-3)/(x-2)');
    await p.waitForFunction(() => document.querySelectorAll('[data-solver-table] thead th').length > 6);
    check('on a phone the page is no wider than the screen', !(await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)));
    check('…and the formula box comes before the steps', await p.evaluate(() => document.querySelector('[data-lab-frame] input').getBoundingClientRect().top < document.querySelector('[data-solver-steps]').getBoundingClientRect().top));
    await p.screenshot({ path: path.join(OUT, 'phone.png'), fullPage: true });
    await p.context().close();
  };
  await Promise.all([desktop(), phone()]);
  check('no errors in the browser', !errors.length, errors.slice(0, 3).join(' | '));
  await browser.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
