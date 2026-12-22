// Chemistry: the two experiments that work with tables, and a chemistry paper answered and marked.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.join(process.env.E2E_OUT, 'chemistry');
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
  const open = async (o) => {
    const ctx = await browser.newContext({ locale: 'el-GR', ...o });
    await ctx.addInitScript(() => localStorage.setItem('lumina.lang', 'el'));
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(`${p.url()}: ${e.message}`));
    p.on('console', (m) => m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 200)));
    return p;
  };
  const read = (p, k) => p.locator(`[data-reading="${k}"] dd`).innerText();
  const rows = (p, i = 0) => p.locator('[data-mole-table]').nth(i).locator('tbody tr').allInnerTexts();
  const clean = (s) => s.replace(/\s+/g, ' ').trim();

  const p = await open({ viewport: { width: 1280, height: 1000 } });
  await p.goto(`${BASE}/?view=lab&id=equilibrium-table`);
  await p.waitForSelector('[data-mole-table]');
  let r = (await rows(p)).map(clean);
  check('1 mol H₂ and 1 mol I₂ with Kc = 64 give 1,6 mol HI', /^Ισορροπία 0,2 0,2 1,6$/.test(r[2]), r.join(' | '));
  check('the yield is 80%', (await read(p, 'Απόδοση')) === '80%');
  check('the steps show formulas, not code', (await p.locator('[data-lab-steps] .katex').count()) > 4 && !(await p.locator('[data-lab-steps]').innerText()).includes('\\frac'));
  await p.screenshot({ path: path.join(OUT, 'equilibrium.png'), fullPage: true });
  await p.getByRole('button', { name: 'Συνέχεια από αυτή την ισορροπία' }).click();
  await p.waitForTimeout(100);
  check('an equilibrium that is kept stays an equilibrium', (await read(p, 'Κατεύθυνση')) === 'ήδη σε ισορροπία');
  await p.getByLabel('n(I₂): γράψτε αριθμό').fill('2');
  await p.keyboard.press('Enter');
  check('adding iodine sends it to the right', (await read(p, 'Κατεύθυνση')) === 'προς τα δεξιά');
  await p.getByLabel('Αντίδραση').selectOption('nh3');
  await p.getByLabel('n(H₂): γράψτε αριθμό').fill('0');
  await p.keyboard.press('Enter');
  await p.getByLabel('n(NH₃): γράψτε αριθμό').fill('0');
  await p.keyboard.press('Enter');
  check('a missing substance is said, not a wrong table', await p.getByText('Βάλτε όλα τα σώματα του ενός μέλους').isVisible());

  await p.goto(`${BASE}/?view=lab&id=acid-table`);
  await p.waitForSelector('[data-mole-table]');
  check('half neutralised: pH = pKa', (await read(p, 'pH')) === '5' && (await read(p, 'Το διάλυμα')) === 'ρυθμιστικό διάλυμα');
  r = (await rows(p)).map(clean);
  check('moles before, change, after', r[0] === 'Πριν 0,1 0,05 0' && r[2] === 'Μετά 0,05 0 0,05', r.join(' | '));
  await p.screenshot({ path: path.join(OUT, 'acids.png'), fullPage: true });
  await p.getByLabel('c₂: γράψτε αριθμό').fill('0,2');
  await p.keyboard.press('Enter');
  check('fully neutralised: a basic solution, pH 9', (await read(p, 'pH')) === '9', await read(p, 'pH'));
  await p.getByLabel('pKa: γράψτε αριθμό').fill('1,5');
  await p.keyboard.press('Enter');
  await p.getByRole('radiogroup', { name: 'Δεύτερο διάλυμα' }).getByRole('radio', { name: 'H₂O' }).click();
  check('too strong for the approximation: it says so', await p.getByText('Όχι: το διάλυμα είναι πολύ αραιό').isVisible());
  await p.context().close();

  const m = await open({ viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true });
  for (const id of ['equilibrium-table', 'acid-table']) {
    await m.goto(`${BASE}/?view=lab&id=${id}`);
    await m.waitForSelector('[data-mole-table]');
    await m.waitForTimeout(200);
    await m.screenshot({ path: path.join(OUT, `phone-${id}.png`), fullPage: true });
    check(`${id} fits a phone`, await m.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  }
  await m.context().close();

  // A paper whose last part starts with measurements in a table.
  const q = await open({ viewport: { width: 1100, height: 1000 } });
  let seed = 0;
  for (let s = 1; s < 60 && !seed; s++) {
    const x = await (await q.request.get(`${BASE}/api/exam/paper?subject=C-2360&seed=${s}&scope=%CE%94`)).json();
    if (x.questions?.[0].items[0].table && x.questions[0].items.some((i) => i.at === '5592/5.6')) seed = s;
  }
  check('a chemistry paper with a table of measurements', seed > 0, String(seed));
  await q.goto(`${BASE}/?view=exam`);
  await q.locator('[data-subject="C-2360"]').click();
  await q.locator('[data-scope]').selectOption('Δ');
  await q.locator('[data-seed]').fill(String(seed));
  await q.locator('[data-start]').click();
  await q.waitForSelector('[data-item="Δ1"]');
  check('the table is a table', (await q.locator('[data-item="Δ1"] table tbody tr').count()) === 3);
  check('each half has its own introduction', (await q.locator('[data-question="Δ"] li > p.bg-slate-50').count()) === 2);
  const box = q.locator('input[data-answer="Δ6"]').first();
  if (await box.count()) {
    await box.fill('1');
    await q.locator('[data-item="Δ6"]').getByRole('button', { name: '·10^' }).click();
    await box.pressSequentially('-5');
    check('a power of ten can be typed with one button', (await box.inputValue()) === '1·10^-5', await box.inputValue());
  }
  await q.screenshot({ path: path.join(OUT, 'paper.png'), fullPage: true });
  check('no errors on the pages', !errors.length, errors.slice(0, 3).join(' | '));
  await browser.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
